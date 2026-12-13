import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { ProductDto, SettingsDto } from "./dto.js";
import { asNumber, cleanColor } from "./http.js";
import { PrismaService } from "./prisma.service.js";

const EMPTY_ACCOUNTS = [
  { name: "صندوق داخل", kind: "cash_in", sortOrder: 1 },
  { name: "صندوق بیرون", kind: "cash_out", sortOrder: 2 },
  { name: "حساب بانکی", kind: "bank", sortOrder: 3 },
  { name: "تنخواه", kind: "petty", sortOrder: 4 },
];

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    const setting = await this.prisma.setting.findUnique({ where: { id: 1 } });
    return {
      stallName: setting?.stallName ?? "",
      stallNumber: setting?.stallNumber ?? "",
      phone: setting?.phone ?? "",
      address: setting?.address ?? "",
      defaultCommission: setting?.defaultCommission ?? 8,
      sampleData: setting?.sampleData ?? false,
    };
  }

  async update(dto: SettingsDto) {
    await this.prisma.setting.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        stallName: dto.stallName.trim(),
        stallNumber: dto.stallNumber?.trim() ?? "",
        phone: dto.phone?.trim() ?? "",
        address: dto.address?.trim() ?? "",
        defaultCommission: dto.defaultCommission,
      },
      update: {
        stallName: dto.stallName.trim(),
        stallNumber: dto.stallNumber?.trim() ?? "",
        phone: dto.phone?.trim() ?? "",
        address: dto.address?.trim() ?? "",
        defaultCommission: dto.defaultCommission,
      },
    });
    return this.get();
  }

  async products() {
    return this.prisma.product.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  }

  async createProduct(dto: ProductDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException("نام کالا را وارد کنید");
    const last = await this.prisma.product.aggregate({ _max: { sortOrder: true } });
    return this.prisma.product.create({
      data: {
        name,
        color: cleanColor(dto.color),
        active: dto.active ?? true,
        sortOrder: (last._max.sortOrder ?? 0) + 1,
      },
    });
  }

  async updateProduct(id: string, dto: ProductDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException("نام کالا را وارد کنید");
    try {
      return await this.prisma.product.update({
        where: { id },
        data: { name, color: cleanColor(dto.color), active: dto.active ?? true },
      });
    } catch {
      throw new BadRequestException("کالا پیدا نشد");
    }
  }

  async removeProduct(id: string) {
    const used = await this.prisma.load.count({ where: { productId: id } });
    if (used > 0) {
      await this.prisma.product.update({ where: { id }, data: { active: false } });
      return { ok: true, deactivated: true };
    }
    await this.prisma.product.delete({ where: { id } });
    return { ok: true, deactivated: false };
  }

  async exportBackup() {
    const [settings, products, contacts, accounts, loads, sales, txns, ledger, cheques, counters] =
      await Promise.all([
        this.prisma.setting.findMany(),
        this.prisma.product.findMany(),
        this.prisma.contact.findMany(),
        this.prisma.account.findMany(),
        this.prisma.load.findMany(),
        this.prisma.sale.findMany(),
        this.prisma.txn.findMany(),
        this.prisma.ledgerEntry.findMany(),
        this.prisma.cheque.findMany(),
        this.prisma.counter.findMany(),
      ]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      products,
      contacts,
      accounts,
      loads: loads.map((load) => ({
        ...load,
        netWeight: asNumber(load.netWeight),
        remainingWeight: asNumber(load.remainingWeight),
        weightLoss: asNumber(load.weightLoss),
      })),
      sales: sales.map((sale) => ({ ...sale, weight: asNumber(sale.weight) })),
      txns,
      ledger,
      cheques,
      counters,
    };
  }

  async importBackup(body: unknown) {
    const data = parseBackup(body);
    await this.prisma.$transaction(async (tx) => {
      await wipe(tx);
      if (data.settings[0]) {
        await tx.setting.create({ data: data.settings[0] });
      }
      if (data.products.length) await tx.product.createMany({ data: data.products });
      if (data.contacts.length) await tx.contact.createMany({ data: data.contacts });
      if (data.accounts.length) await tx.account.createMany({ data: data.accounts });
      if (data.loads.length) await tx.load.createMany({ data: data.loads });
      if (data.sales.length) await tx.sale.createMany({ data: data.sales });
      if (data.txns.length) await tx.txn.createMany({ data: data.txns });
      if (data.ledger.length) await tx.ledgerEntry.createMany({ data: data.ledger });
      if (data.cheques.length) await tx.cheque.createMany({ data: data.cheques });
      if (data.counters.length) await tx.counter.createMany({ data: data.counters });
    });
    return { ok: true };
  }

  async clearSample() {
    await this.prisma.$transaction(async (tx) => {
      await wipe(tx);
      await tx.setting.create({
        data: {
          id: 1,
          stallName: "حجره من",
          stallNumber: "",
          phone: "",
          address: "",
          defaultCommission: 8,
          sampleData: false,
        },
      });
      await tx.account.createMany({ data: EMPTY_ACCOUNTS });
    });
    return { ok: true };
  }
}

export async function wipe(tx: Prisma.TransactionClient): Promise<void> {
  await tx.cheque.deleteMany();
  await tx.ledgerEntry.deleteMany();
  await tx.txn.deleteMany();
  await tx.sale.deleteMany();
  await tx.load.deleteMany();
  await tx.contact.deleteMany();
  await tx.product.deleteMany();
  await tx.account.deleteMany();
  await tx.counter.deleteMany();
  await tx.setting.deleteMany();
}

function parseBackup(body: unknown) {
  if (!body || typeof body !== "object") throw new BadRequestException("فایل پشتیبان معتبر نیست");
  const record = body as Record<string, unknown>;
  if (record.version !== 1) throw new BadRequestException("نسخه فایل پشتیبان پشتیبانی نمی‌شود");
  const settings = asArray(record.settings, "settings").slice(0, 1).map(parseSetting);
  return {
    settings,
    products: asArray(record.products, "products").map(parseProduct),
    contacts: asArray(record.contacts, "contacts").map(parseContact),
    accounts: asArray(record.accounts, "accounts").map(parseAccount),
    loads: asArray(record.loads, "loads").map(parseLoad),
    sales: asArray(record.sales, "sales").map(parseSale),
    txns: asArray(record.txns, "txns").map(parseTxn),
    ledger: asArray(record.ledger, "ledger").map(parseLedger),
    cheques: asArray(record.cheques, "cheques").map(parseCheque),
    counters: asArray(record.counters, "counters").map(parseCounter),
  };
}

function asArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value) || value.length > 5000) {
    throw new BadRequestException(`بخش ${label} در فایل پشتیبان معتبر نیست`);
  }
  return value;
}

function obj(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") throw new BadRequestException("فایل پشتیبان معتبر نیست");
  return value as Record<string, unknown>;
}

function str(value: unknown, max = 500): string {
  if (typeof value !== "string" || value.length > max) throw new BadRequestException("فایل پشتیبان معتبر نیست");
  return value;
}

function num(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new BadRequestException("فایل پشتیبان معتبر نیست");
  }
  return value;
}

function bool(value: unknown): boolean {
  if (typeof value !== "boolean") throw new BadRequestException("فایل پشتیبان معتبر نیست");
  return value;
}

function id(value: unknown): string {
  const text = str(value, 80);
  if (!/^[0-9a-f-]{36}$/i.test(text)) throw new BadRequestException("فایل پشتیبان معتبر نیست");
  return text;
}

function optionalId(value: unknown): string | null {
  if (value == null) return null;
  return id(value);
}

function dateStr(value: unknown): string {
  const text = str(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new BadRequestException("فایل پشتیبان معتبر نیست");
  return text;
}

function when(value: unknown): Date {
  if (typeof value !== "string") throw new BadRequestException("فایل پشتیبان معتبر نیست");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new BadRequestException("فایل پشتیبان معتبر نیست");
  return date;
}

function parseSetting(value: unknown) {
  const row = obj(value);
  return {
    id: 1,
    stallName: str(row.stallName, 120),
    stallNumber: str(row.stallNumber, 40),
    phone: str(row.phone, 40),
    address: str(row.address, 200),
    defaultCommission: num(row.defaultCommission),
    sampleData: bool(row.sampleData),
  };
}

function parseProduct(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    name: str(row.name, 80),
    color: cleanColor(typeof row.color === "string" ? row.color : undefined),
    active: bool(row.active),
    sortOrder: num(row.sortOrder),
  };
}

function parseContact(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    name: str(row.name, 120),
    phone: str(row.phone, 40),
    note: str(row.note, 500),
    isOwner: bool(row.isOwner),
    isCustomer: bool(row.isCustomer),
    isPartner: bool(row.isPartner),
    createdAt: when(row.createdAt),
  };
}

function parseAccount(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    name: str(row.name, 80),
    kind: str(row.kind, 20),
    sortOrder: num(row.sortOrder),
  };
}

function parseLoad(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    code: num(row.code),
    type: str(row.type, 20),
    status: str(row.status, 20),
    productId: id(row.productId),
    ownerId: optionalId(row.ownerId),
    partnerId: optionalId(row.partnerId),
    partnerShare: num(row.partnerShare),
    commissionRate: num(row.commissionRate),
    crateCount: num(row.crateCount),
    netWeight: num(row.netWeight),
    remainingCrates: num(row.remainingCrates),
    remainingWeight: num(row.remainingWeight),
    freight: num(row.freight),
    unloading: num(row.unloading),
    scaleFee: num(row.scaleFee),
    tip: num(row.tip),
    advance: num(row.advance),
    paidOut: num(row.paidOut),
    purchasePrice: num(row.purchasePrice),
    plate: str(row.plate, 40),
    date: dateStr(row.date),
    weightLoss: num(row.weightLoss),
    carriedToId: optionalId(row.carriedToId),
    note: str(row.note, 500),
    settled: bool(row.settled),
    settledAt: row.settledAt == null ? null : dateStr(row.settledAt),
    payoutAccountId: optionalId(row.payoutAccountId),
    createdAt: when(row.createdAt),
  };
}

function parseSale(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    invoiceNo: num(row.invoiceNo),
    loadId: id(row.loadId),
    customerId: optionalId(row.customerId),
    date: dateStr(row.date),
    crates: num(row.crates),
    weight: num(row.weight),
    unitPrice: num(row.unitPrice),
    total: num(row.total),
    payMethod: str(row.payMethod, 20),
    cashAmount: num(row.cashAmount),
    cardAmount: num(row.cardAmount),
    creditAmount: num(row.creditAmount),
    note: str(row.note, 300),
    createdAt: when(row.createdAt),
  };
}

function parseTxn(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    accountId: id(row.accountId),
    amount: num(row.amount),
    date: dateStr(row.date),
    kind: str(row.kind, 40),
    description: str(row.description, 300),
    refType: str(row.refType, 40),
    refId: str(row.refId, 80),
    createdAt: when(row.createdAt),
  };
}

function parseLedger(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    contactId: id(row.contactId),
    date: dateStr(row.date),
    amount: num(row.amount),
    description: str(row.description, 300),
    kind: str(row.kind, 40),
    refType: str(row.refType, 40),
    refId: str(row.refId, 80),
    createdAt: when(row.createdAt),
  };
}

function parseCheque(value: unknown) {
  const row = obj(value);
  return {
    id: id(row.id),
    direction: str(row.direction, 10),
    amount: num(row.amount),
    dueDate: dateStr(row.dueDate),
    status: str(row.status, 20),
    number: str(row.number, 40),
    bankName: str(row.bankName, 80),
    contactId: optionalId(row.contactId),
    accountId: optionalId(row.accountId),
    note: str(row.note, 300),
    posted: bool(row.posted),
    createdAt: when(row.createdAt),
  };
}

function parseCounter(value: unknown) {
  const row = obj(value);
  return { name: str(row.name, 40), value: num(row.value) };
}
