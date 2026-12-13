import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { CreateSaleDto } from "./dto.js";
import { asNumber, badDate, kg, lineTotal, nextNumber } from "./http.js";
import { mapSale } from "./map.js";
import { PrismaService } from "./prisma.service.js";

const saleInclude = {
  load: { include: { product: true } },
  customer: true,
} satisfies Prisma.SaleInclude;

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(date?: string) {
    if (date) badDate(date);
    const rows = await this.prisma.sale.findMany({
      where: date ? { date } : {},
      include: saleInclude,
      orderBy: { createdAt: "desc" },
      take: date ? 200 : 100,
    });
    return rows.map(mapSale);
  }

  async get(id: string) {
    const sale = await this.prisma.sale.findUnique({ where: { id }, include: saleInclude });
    if (!sale) throw new NotFoundException("فاکتور پیدا نشد");
    return mapSale(sale);
  }

  async invoice(id: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: saleInclude,
    });
    if (!sale) throw new NotFoundException("فاکتور پیدا نشد");
    const stall = await this.prisma.setting.findUnique({ where: { id: 1 } });
    return {
      invoiceNo: sale.invoiceNo,
      date: sale.date,
      customerName: sale.customer?.name ?? "مشتری نقدی",
      productName: sale.load.product.name,
      crates: sale.crates,
      weight: asNumber(sale.weight),
      unitPrice: sale.unitPrice,
      total: sale.total,
      payMethod: sale.payMethod,
      cashAmount: sale.cashAmount,
      cardAmount: sale.cardAmount,
      creditAmount: sale.creditAmount,
      stallName: stall?.stallName ?? "",
      stallNumber: stall?.stallNumber ?? "",
      phone: stall?.phone ?? "",
      address: stall?.address ?? "",
    };
  }

  async create(dto: CreateSaleDto) {
    badDate(dto.date);
    const weight = kg(dto.weight);
    if (weight.lessThanOrEqualTo(0)) throw new BadRequestException("وزن را وارد کنید");
    const total = lineTotal(weight, dto.unitPrice);
    const split = this.split(dto, total);
    if (split.credit > 0 && !dto.customerId) {
      throw new BadRequestException("برای نسیه باید مشتری انتخاب شود");
    }

    const id = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Load" WHERE id = ${dto.loadId}::uuid FOR UPDATE`;
      const load = await tx.load.findUnique({
        where: { id: dto.loadId },
        include: { product: true },
      });
      if (!load || load.status !== "active") throw new BadRequestException("بار فعال پیدا نشد");
      if (dto.crates > load.remainingCrates) {
        throw new BadRequestException("تعداد جعبه از مانده بار بیشتر است");
      }
      if (weight.greaterThan(load.remainingWeight)) {
        throw new BadRequestException("وزن از مانده بار بیشتر است");
      }
      if (dto.customerId) {
        const customer = await tx.contact.findUnique({ where: { id: dto.customerId } });
        if (!customer) throw new BadRequestException("مشتری پیدا نشد");
      }

      const invoiceNo = await nextNumber(tx, "invoice", 1001);
      const sale = await tx.sale.create({
        data: {
          invoiceNo,
          loadId: load.id,
          customerId: dto.customerId ?? null,
          date: dto.date,
          crates: dto.crates,
          weight,
          unitPrice: dto.unitPrice,
          total,
          payMethod: dto.payMethod,
          cashAmount: split.cash,
          cardAmount: split.card,
          creditAmount: split.credit,
          note: dto.note?.trim() ?? "",
        },
      });
      await tx.load.update({
        where: { id: load.id },
        data: {
          remainingCrates: load.remainingCrates - dto.crates,
          remainingWeight: new Prisma.Decimal(load.remainingWeight).minus(weight),
        },
      });
      const description = `فروش ${load.product.name} فاکتور ${invoiceNo}`;
      if (split.cash > 0) {
        const accountId = await this.account(tx, dto.cashAccountId, "cash_in", "صندوق نقدی تعریف نشده است");
        await tx.txn.create({
          data: {
            accountId,
            amount: split.cash,
            date: dto.date,
            kind: "sale_cash",
            description,
            refType: "sale",
            refId: sale.id,
          },
        });
      }
      if (split.card > 0) {
        const accountId = await this.account(tx, dto.cardAccountId, "bank", "حساب بانکی تعریف نشده است");
        await tx.txn.create({
          data: {
            accountId,
            amount: split.card,
            date: dto.date,
            kind: "sale_card",
            description,
            refType: "sale",
            refId: sale.id,
          },
        });
      }
      if (split.credit > 0 && dto.customerId) {
        await tx.ledgerEntry.create({
          data: {
            contactId: dto.customerId,
            date: dto.date,
            amount: split.credit,
            description,
            kind: "sale_credit",
            refType: "sale",
            refId: sale.id,
          },
        });
      }
      return sale.id;
    });
    return this.get(id);
  }

  async remove(id: string): Promise<{ ok: true }> {
    await this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({ where: { id } });
      if (!sale) throw new NotFoundException("فاکتور پیدا نشد");
      await tx.$queryRaw`SELECT id FROM "Load" WHERE id = ${sale.loadId}::uuid FOR UPDATE`;
      const load = await tx.load.findUnique({ where: { id: sale.loadId } });
      if (!load) throw new NotFoundException("بار پیدا نشد");
      if (load.status !== "active") {
        throw new BadRequestException("فروش بار بسته‌شده حذف نمی‌شود");
      }
      const nextWeight = Prisma.Decimal.min(
        new Prisma.Decimal(load.netWeight),
        new Prisma.Decimal(load.remainingWeight).plus(sale.weight),
      );
      await tx.load.update({
        where: { id: load.id },
        data: {
          remainingCrates: Math.min(load.crateCount, load.remainingCrates + sale.crates),
          remainingWeight: nextWeight,
        },
      });
      await tx.txn.deleteMany({ where: { refType: "sale", refId: id } });
      await tx.ledgerEntry.deleteMany({ where: { refType: "sale", refId: id } });
      await tx.sale.delete({ where: { id } });
    });
    return { ok: true };
  }

  private split(dto: CreateSaleDto, total: number) {
    if (dto.payMethod === "cash") return { cash: total, card: 0, credit: 0 };
    if (dto.payMethod === "card") return { cash: 0, card: total, credit: 0 };
    if (dto.payMethod === "credit") return { cash: 0, card: 0, credit: total };
    const cash = dto.cashAmount ?? 0;
    const card = dto.cardAmount ?? 0;
    const credit = dto.creditAmount ?? 0;
    if (cash + card + credit !== total) {
      throw new BadRequestException("جمع مبالغ پرداخت با مبلغ فاکتور برابر نیست");
    }
    return { cash, card, credit };
  }

  private async account(
    tx: Prisma.TransactionClient,
    id: string | undefined,
    kind: string,
    missing: string,
  ): Promise<string> {
    if (id) {
      const account = await tx.account.findUnique({ where: { id } });
      if (!account) throw new BadRequestException("حساب انتخاب‌شده پیدا نشد");
      return account.id;
    }
    const fallback = await tx.account.findFirst({ where: { kind }, orderBy: { sortOrder: "asc" } });
    if (!fallback) throw new BadRequestException(missing);
    return fallback.id;
  }
}
