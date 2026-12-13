import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ContactDto, LedgerMoveDto } from "./dto.js";
import { badDate, money } from "./http.js";
import { loadInclude, type LoadRecord } from "./map.js";
import { PrismaService } from "./prisma.service.js";
import { computeSafi, type LoadType } from "./safi-math.js";

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(role?: string) {
    const where =
      role === "owner"
        ? { isOwner: true }
        : role === "customer"
          ? { isCustomer: true }
          : role === "partner"
            ? { isPartner: true }
            : {};
    const [contacts, ledger, loads] = await Promise.all([
      this.prisma.contact.findMany({ where, orderBy: { name: "asc" } }),
      this.prisma.ledgerEntry.groupBy({ by: ["contactId"], _sum: { amount: true } }),
      this.prisma.load.findMany({ include: loadInclude }),
    ]);
    const ledgerMap = new Map(ledger.map((row) => [row.contactId, row._sum.amount ?? 0]));
    return contacts.map((contact) => ({
      id: contact.id,
      name: contact.name,
      phone: contact.phone,
      note: contact.note,
      isOwner: contact.isOwner,
      isCustomer: contact.isCustomer,
      isPartner: contact.isPartner,
      balance: (ledgerMap.get(contact.id) ?? 0) + virtualBalance(contact.id, loads),
    }));
  }

  async get(id: string) {
    const contact = await this.prisma.contact.findUnique({ where: { id } });
    if (!contact) throw new NotFoundException("شخص پیدا نشد");
    const [people] = [await this.list()];
    const summary = people.find((person) => person.id === id);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { contactId: id },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    });
    const loads = await this.prisma.load.findMany({
      where: {
        OR: [
          { ownerId: id, type: "consignment" },
          { partnerId: id, type: "partnership" },
        ],
      },
      include: loadInclude,
      orderBy: { code: "asc" },
    });
    const lines: Array<{ date: string; description: string; amount: number; kind: string; at: number }> = [];
    for (const entry of entries) {
      lines.push({
        date: entry.date,
        description: entry.description,
        amount: entry.amount,
        kind: entry.kind,
        at: entry.createdAt.getTime(),
      });
    }
    for (const load of loads) {
      const result = computeSafi({
        type: load.type as LoadType,
        commissionRate: load.commissionRate,
        partnerShare: load.partnerShare,
        freight: load.freight,
        unloading: load.unloading,
        scaleFee: load.scaleFee,
        tip: load.tip,
        advance: 0,
        paidOut: 0,
        gross: load.sales.reduce((sum, sale) => sum + sale.total, 0),
      });
      if (result.gross === 0 && result.costs === 0 && load.advance === 0 && load.paidOut === 0) {
        continue;
      }
      const obligation =
        result.partnerShareAmount != null
          ? -result.partnerShareAmount
          : -(result.gross - result.commission - result.costs);
      lines.push({
        date: load.date,
        description: `صافی بار ${load.code} ${load.product.name} پس از کارمزد و هزینه`,
        amount: obligation,
        kind: "safi",
        at: load.createdAt.getTime(),
      });
      if (load.advance > 0) {
        lines.push({
          date: load.date,
          description: `مساعده بار ${load.code}`,
          amount: load.advance,
          kind: "advance",
          at: load.createdAt.getTime() + 1,
        });
      }
      if (load.paidOut > 0) {
        lines.push({
          date: load.settledAt || load.date,
          description: `پرداخت صافی بار ${load.code}`,
          amount: load.paidOut,
          kind: "safi_payout",
          at: load.createdAt.getTime() + 2,
        });
      }
    }
    lines.sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
    let running = 0;
    const ledgerLines = lines.map((line) => {
      running += line.amount;
      return {
        date: line.date,
        description: line.description,
        amount: line.amount,
        kind: line.kind,
        running,
      };
    });
    return {
      ...(summary ?? {
        id: contact.id,
        name: contact.name,
        phone: contact.phone,
        note: contact.note,
        isOwner: contact.isOwner,
        isCustomer: contact.isCustomer,
        isPartner: contact.isPartner,
        balance: running,
      }),
      ledger: ledgerLines.reverse(),
    };
  }

  async create(dto: ContactDto) {
    this.ensureRole(dto);
    const contact = await this.prisma.contact.create({
      data: {
        name: dto.name.trim(),
        phone: dto.phone?.trim() ?? "",
        note: dto.note?.trim() ?? "",
        isOwner: dto.isOwner,
        isCustomer: dto.isCustomer,
        isPartner: dto.isPartner,
      },
    });
    return this.get(contact.id);
  }

  async update(id: string, dto: ContactDto) {
    this.ensureRole(dto);
    const existing = await this.prisma.contact.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("شخص پیدا نشد");
    await this.prisma.contact.update({
      where: { id },
      data: {
        name: dto.name.trim(),
        phone: dto.phone?.trim() ?? "",
        note: dto.note?.trim() ?? "",
        isOwner: dto.isOwner,
        isCustomer: dto.isCustomer,
        isPartner: dto.isPartner,
      },
    });
    return this.get(id);
  }

  async move(id: string, dto: LedgerMoveDto) {
    badDate(dto.date);
    const amount = money(dto.amount);
    const contact = await this.prisma.contact.findUnique({ where: { id } });
    if (!contact) throw new NotFoundException("شخص پیدا نشد");
    const account = await this.prisma.account.findUnique({ where: { id: dto.accountId } });
    if (!account) throw new BadRequestException("حساب صندوق پیدا نشد");
    const receipt = dto.direction === "receipt";
    const description =
      dto.description?.trim() ||
      (receipt ? `دریافت از ${contact.name}` : `پرداخت به ${contact.name}`);
    await this.prisma.$transaction([
      this.prisma.ledgerEntry.create({
        data: {
          contactId: id,
          date: dto.date,
          amount: receipt ? -amount : amount,
          description,
          kind: receipt ? "manual_receipt" : "manual_payment",
          refType: "manual",
          refId: "",
        },
      }),
      this.prisma.txn.create({
        data: {
          accountId: account.id,
          amount: receipt ? amount : -amount,
          date: dto.date,
          kind: receipt ? "receipt" : "payment",
          description,
          refType: "manual",
          refId: id,
        },
      }),
    ]);
    return this.get(id);
  }

  private ensureRole(dto: ContactDto): void {
    if (!dto.name.trim()) throw new BadRequestException("نام را وارد کنید");
    if (!dto.isOwner && !dto.isCustomer && !dto.isPartner) {
      throw new BadRequestException("حداقل یک نقش انتخاب کنید");
    }
  }
}

function virtualBalance(contactId: string, loads: LoadRecord[]): number {
  let total = 0;
  for (const load of loads) {
    const mine =
      (load.type === "consignment" && load.ownerId === contactId) ||
      (load.type === "partnership" && load.partnerId === contactId);
    if (!mine) continue;
    const result = computeSafi({
      type: load.type as LoadType,
      commissionRate: load.commissionRate,
      partnerShare: load.partnerShare,
      freight: load.freight,
      unloading: load.unloading,
      scaleFee: load.scaleFee,
      tip: load.tip,
      advance: load.advance,
      paidOut: load.paidOut,
      gross: load.sales.reduce((sum, sale) => sum + sale.total, 0),
    });
    total += -result.remaining;
  }
  return total;
}
