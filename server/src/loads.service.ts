import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AdvanceDto, CreateLoadDto, UpdateLoadDto, WeightActionDto } from "./dto.js";
import { asNumber, badDate, kg, money, nextNumber } from "./http.js";
import { loadInclude, mapLoad, type LoadRecord } from "./map.js";
import { PrismaService } from "./prisma.service.js";

@Injectable()
export class LoadsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(status?: string): Promise<ReturnType<typeof mapLoad>[]> {
    const where = status ? { status } : {};
    const rows = await this.prisma.load.findMany({
      where,
      include: loadInclude,
      orderBy: { code: "desc" },
    });
    return rows.map(mapLoad);
  }

  async get(id: string): Promise<ReturnType<typeof mapLoad>> {
    return mapLoad(await this.require(id));
  }

  async create(dto: CreateLoadDto): Promise<ReturnType<typeof mapLoad>> {
    badDate(dto.date);
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new BadRequestException("کالا پیدا نشد");
    const weight = kg(dto.netWeight);
    if (weight.lessThanOrEqualTo(0)) throw new BadRequestException("وزن را وارد کنید");

    if ((dto.type === "consignment" || dto.type === "purchase") && !dto.ownerId) {
      throw new BadRequestException("صاحب بار را انتخاب کنید");
    }
    if (dto.type === "partnership" && !dto.partnerId) {
      throw new BadRequestException("شریک را انتخاب کنید");
    }
    if (dto.ownerId) await this.requireContact(dto.ownerId);
    if (dto.partnerId) await this.requireContact(dto.partnerId);

    const settings = await this.prisma.setting.findUnique({ where: { id: 1 } });
    const commissionRate =
      dto.type === "purchase" ? 0 : (dto.commissionRate ?? settings?.defaultCommission ?? 8);
    const partnerShare = dto.type === "partnership" ? (dto.partnerShare ?? 0) : 0;
    if (dto.type === "partnership" && (partnerShare <= 0 || partnerShare > 100)) {
      throw new BadRequestException("درصد سهم شریک را وارد کنید");
    }
    const advance = dto.type === "purchase" ? 0 : money(dto.advance ?? 0, "مساعده");
    const payNow = dto.type === "purchase" && dto.payNow === true;
    const purchasePrice = dto.type === "purchase" ? money(dto.purchasePrice ?? 0, "قیمت خرید") : 0;
    if (dto.type === "purchase" && purchasePrice <= 0) {
      throw new BadRequestException("قیمت خرید هر کیلو را وارد کنید");
    }

    const id = await this.prisma.$transaction(async (tx) => {
      const code = await nextNumber(tx, "load", 101);
      const load = await tx.load.create({
        data: {
          code,
          type: dto.type,
          status: "active",
          productId: dto.productId,
          ownerId: dto.ownerId ?? null,
          partnerId: dto.type === "partnership" ? (dto.partnerId ?? null) : null,
          partnerShare,
          commissionRate,
          crateCount: dto.crateCount,
          netWeight: weight,
          remainingCrates: dto.crateCount,
          remainingWeight: weight,
          freight: money(dto.freight ?? 0, "کرایه"),
          unloading: money(dto.unloading ?? 0, "تخلیه"),
          scaleFee: money(dto.scaleFee ?? 0, "باسکول"),
          tip: money(dto.tip ?? 0, "انعام"),
          advance: 0,
          purchasePrice,
          plate: dto.plate?.trim() ?? "",
          date: dto.date,
          note: dto.note?.trim() ?? "",
        },
      });

      if (payNow && dto.ownerId) {
        const goods = lineCost(weight, purchasePrice);
        const totalCost = goods + load.freight + load.unloading + load.scaleFee + load.tip;
        const accountId = await this.resolveAccount(tx, dto.accountId, "cash_in");
        const description = `خرید بار ${code} ${product.name}`;
        await tx.txn.create({
          data: {
            accountId,
            amount: -totalCost,
            date: dto.date,
            kind: "purchase",
            description,
            refType: "load",
            refId: load.id,
          },
        });
        await tx.ledgerEntry.createMany({
          data: [
            {
              contactId: dto.ownerId,
              date: dto.date,
              amount: -totalCost,
              description: `بهای ${description}`,
              kind: "purchase_debt",
              refType: "load",
              refId: load.id,
            },
            {
              contactId: dto.ownerId,
              date: dto.date,
              amount: totalCost,
              description: `پرداخت ${description}`,
              kind: "purchase_payment",
              refType: "load",
              refId: load.id,
            },
          ],
        });
      } else if (dto.type === "purchase" && dto.ownerId) {
        const goods = lineCost(weight, purchasePrice);
        const totalCost = goods + (dto.freight ?? 0) + (dto.unloading ?? 0) + (dto.scaleFee ?? 0) + (dto.tip ?? 0);
        await tx.ledgerEntry.create({
          data: {
            contactId: dto.ownerId,
            date: dto.date,
            amount: -money(totalCost),
            description: `بهای خرید بار ${code} ${product.name}`,
            kind: "purchase_debt",
            refType: "load",
            refId: load.id,
          },
        });
      }

      if (advance > 0) {
        const accountId = await this.resolveAccount(tx, dto.accountId, "cash_in");
        await this.applyAdvance(tx, load.id, advance, accountId, dto.date, code, product.name);
      }
      return load.id;
    });
    return this.get(id);
  }

  async update(id: string, dto: UpdateLoadDto): Promise<ReturnType<typeof mapLoad>> {
    const load = await this.require(id);
    if (dto.date) badDate(dto.date);
    const soldCrates = load.sales.reduce((sum, sale) => sum + sale.crates, 0);
    const soldWeight = load.sales.reduce((sum, sale) => sum + asNumber(sale.weight), 0);
    if (load.status !== "active" && (dto.crateCount != null || dto.netWeight != null)) {
      throw new BadRequestException("مقدار بار بسته‌شده را نمی‌توان تغییر داد");
    }
    let crateCount = load.crateCount;
    let netWeight = new Prisma.Decimal(load.netWeight);
    if (dto.crateCount != null) {
      if (dto.crateCount < soldCrates) {
        throw new BadRequestException("تعداد جعبه از مقدار فروش‌رفته کمتر است");
      }
      crateCount = dto.crateCount;
    }
    if (dto.netWeight != null) {
      const next = kg(dto.netWeight);
      if (next.lessThan(new Prisma.Decimal(soldWeight.toFixed(3)))) {
        throw new BadRequestException("وزن از مقدار فروش‌رفته کمتر است");
      }
      netWeight = next;
    }
    if (dto.ownerId) await this.requireContact(dto.ownerId);
    if (dto.partnerId) await this.requireContact(dto.partnerId);
    await this.prisma.load.update({
      where: { id },
      data: {
        ownerId: dto.ownerId ?? undefined,
        partnerId: dto.partnerId ?? undefined,
        partnerShare: dto.partnerShare,
        commissionRate: dto.commissionRate,
        crateCount,
        netWeight,
        remainingCrates: load.status === "active" ? crateCount - soldCrates : load.remainingCrates,
        remainingWeight:
          load.status === "active"
            ? netWeight.minus(new Prisma.Decimal(soldWeight.toFixed(3)))
            : undefined,
        freight: dto.freight,
        unloading: dto.unloading,
        scaleFee: dto.scaleFee,
        tip: dto.tip,
        purchasePrice: dto.purchasePrice,
        plate: dto.plate?.trim(),
        date: dto.date,
        note: dto.note?.trim(),
      },
    });
    return this.get(id);
  }

  async advance(id: string, dto: AdvanceDto): Promise<ReturnType<typeof mapLoad>> {
    badDate(dto.date);
    const amount = money(dto.amount, "مساعده");
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Load" WHERE id = ${id}::uuid FOR UPDATE`;
      const load = await tx.load.findUnique({ where: { id }, include: { product: true } });
      if (!load) throw new NotFoundException("بار پیدا نشد");
      if (load.status !== "active") throw new BadRequestException("فقط روی بار فعال می‌توان مساعده داد");
      if (load.type === "purchase") throw new BadRequestException("خرید قطعی مساعده ندارد");
      await this.applyAdvance(tx, id, amount, dto.accountId, dto.date, load.code, load.product.name);
    });
    return this.get(id);
  }

  async close(id: string, dto: WeightActionDto): Promise<ReturnType<typeof mapLoad>> {
    badDate(dto.date);
    const loss = kg(dto.weightLoss);
    await this.prisma.$transaction(async (tx) => {
      const load = await this.lock(tx, id);
      if (load.status !== "active") throw new BadRequestException("این بار فعال نیست");
      if (loss.greaterThan(load.remainingWeight)) {
        throw new BadRequestException("افت وزن از مانده بیشتر است");
      }
      await tx.load.update({
        where: { id },
        data: {
          status: "closed",
          weightLoss: loss,
          remainingCrates: 0,
          remainingWeight: new Prisma.Decimal(0),
        },
      });
    });
    return this.get(id);
  }

  async carry(id: string, dto: WeightActionDto): Promise<ReturnType<typeof mapLoad>> {
    badDate(dto.date);
    const loss = kg(dto.weightLoss);
    const createdId = await this.prisma.$transaction(async (tx) => {
      const load = await this.lock(tx, id);
      if (load.status !== "active") throw new BadRequestException("این بار فعال نیست");
      if (loss.greaterThan(load.remainingWeight)) {
        throw new BadRequestException("افت وزن از مانده بیشتر است");
      }
      const nextWeight = new Prisma.Decimal(load.remainingWeight).minus(loss);
      if (nextWeight.lessThanOrEqualTo(0) && load.remainingCrates === 0) {
        throw new BadRequestException("چیزی برای انتقال نمانده است");
      }
      const code = await nextNumber(tx, "load", 101);
      const created = await tx.load.create({
        data: {
          code,
          type: load.type,
          status: "active",
          productId: load.productId,
          ownerId: load.ownerId,
          partnerId: load.partnerId,
          partnerShare: load.partnerShare,
          commissionRate: load.commissionRate,
          crateCount: load.remainingCrates,
          netWeight: nextWeight,
          remainingCrates: load.remainingCrates,
          remainingWeight: nextWeight,
          purchasePrice: load.purchasePrice,
          plate: load.plate,
          date: dto.date,
          note: `مانده بار ${load.code}`,
        },
      });
      await tx.load.update({
        where: { id },
        data: {
          status: "carried",
          weightLoss: loss,
          remainingCrates: 0,
          remainingWeight: new Prisma.Decimal(0),
          carriedToId: created.id,
        },
      });
      return created.id;
    });
    return this.get(createdId);
  }

  async remove(id: string): Promise<{ ok: true }> {
    const load = await this.require(id);
    if (load.sales.length > 0) throw new BadRequestException("بار دارای فروش است و حذف نمی‌شود");
    if (load.paidOut > 0) throw new BadRequestException("برای این بار پرداخت صافی ثبت شده است");
    await this.prisma.$transaction([
      this.prisma.txn.deleteMany({ where: { refType: "load", refId: id } }),
      this.prisma.ledgerEntry.deleteMany({ where: { refType: "load", refId: id } }),
      this.prisma.load.delete({ where: { id } }),
    ]);
    return { ok: true };
  }

  private async require(id: string): Promise<LoadRecord> {
    const load = await this.prisma.load.findUnique({ where: { id }, include: loadInclude });
    if (!load) throw new NotFoundException("بار پیدا نشد");
    return load;
  }

  private async lock(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM "Load" WHERE id = ${id}::uuid FOR UPDATE`;
    const load = await tx.load.findUnique({ where: { id } });
    if (!load) throw new NotFoundException("بار پیدا نشد");
    return load;
  }

  private async requireContact(id: string): Promise<void> {
    const contact = await this.prisma.contact.findUnique({ where: { id } });
    if (!contact) throw new BadRequestException("شخص انتخاب‌شده پیدا نشد");
  }

  private async resolveAccount(
    tx: Prisma.TransactionClient,
    accountId: string | undefined,
    kind: string,
  ): Promise<string> {
    if (accountId) {
      const account = await tx.account.findUnique({ where: { id: accountId } });
      if (!account) throw new BadRequestException("حساب صندوق پیدا نشد");
      return account.id;
    }
    const fallback = await tx.account.findFirst({ where: { kind }, orderBy: { sortOrder: "asc" } });
    if (!fallback) throw new BadRequestException("صندوق نقدی تعریف نشده است");
    return fallback.id;
  }

  private async applyAdvance(
    tx: Prisma.TransactionClient,
    loadId: string,
    amount: number,
    accountId: string,
    date: string,
    code: number,
    productName: string,
  ): Promise<void> {
    const account = await tx.account.findUnique({ where: { id: accountId } });
    if (!account) throw new BadRequestException("حساب صندوق پیدا نشد");
    await tx.load.update({ where: { id: loadId }, data: { advance: { increment: amount } } });
    await tx.txn.create({
      data: {
        accountId,
        amount: -amount,
        date,
        kind: "advance",
        description: `مساعده بار ${code} ${productName}`,
        refType: "load",
        refId: loadId,
      },
    });
  }
}

function lineCost(weight: Prisma.Decimal, unitPrice: number): number {
  return weight.mul(unitPrice).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}
