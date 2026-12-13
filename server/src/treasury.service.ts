import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { AccountDto, AccountMoveDto, ChequeDto, ChequeStatusDto, TransferDto } from "./dto.js";
import { badDate, money } from "./http.js";
import { PrismaService } from "./prisma.service.js";

@Injectable()
export class TreasuryService {
  constructor(private readonly prisma: PrismaService) {}

  async accounts() {
    const [accounts, sums] = await Promise.all([
      this.prisma.account.findMany({ orderBy: { sortOrder: "asc" } }),
      this.prisma.txn.groupBy({ by: ["accountId"], _sum: { amount: true } }),
    ]);
    const balances = new Map(sums.map((row) => [row.accountId, row._sum.amount ?? 0]));
    return accounts.map((account) => ({
      id: account.id,
      name: account.name,
      kind: account.kind,
      sortOrder: account.sortOrder,
      balance: balances.get(account.id) ?? 0,
    }));
  }

  async txns(accountId: string) {
    const account = await this.prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundException("حساب پیدا نشد");
    const rows = await this.prisma.txn.findMany({
      where: { accountId },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return rows.map((row) => ({
      id: row.id,
      amount: row.amount,
      date: row.date,
      kind: row.kind,
      description: row.description,
    }));
  }

  async createAccount(dto: AccountDto) {
    const last = await this.prisma.account.aggregate({ _max: { sortOrder: true } });
    await this.prisma.account.create({
      data: {
        name: dto.name.trim(),
        kind: dto.kind,
        sortOrder: (last._max.sortOrder ?? 0) + 1,
      },
    });
    return this.accounts();
  }

  async transfer(dto: TransferDto) {
    badDate(dto.date);
    if (dto.fromId === dto.toId) throw new BadRequestException("حساب مبدأ و مقصد یکی است");
    const amount = money(dto.amount);
    const [from, to] = await Promise.all([
      this.prisma.account.findUnique({ where: { id: dto.fromId } }),
      this.prisma.account.findUnique({ where: { id: dto.toId } }),
    ]);
    if (!from || !to) throw new BadRequestException("حساب پیدا نشد");
    const description = dto.description?.trim() || `انتقال از ${from.name} به ${to.name}`;
    const refId = randomUUID();
    await this.prisma.txn.createMany({
      data: [
        {
          accountId: from.id,
          amount: -amount,
          date: dto.date,
          kind: "transfer_out",
          description,
          refType: "transfer",
          refId,
        },
        {
          accountId: to.id,
          amount,
          date: dto.date,
          kind: "transfer_in",
          description,
          refType: "transfer",
          refId,
        },
      ],
    });
    return this.accounts();
  }

  async move(dto: AccountMoveDto) {
    badDate(dto.date);
    const amount = money(dto.amount);
    const account = await this.prisma.account.findUnique({ where: { id: dto.accountId } });
    if (!account) throw new BadRequestException("حساب پیدا نشد");
    await this.prisma.txn.create({
      data: {
        accountId: account.id,
        amount: dto.direction === "in" ? amount : -amount,
        date: dto.date,
        kind: dto.direction === "in" ? "manual_in" : "manual_out",
        description: dto.description.trim(),
        refType: "manual",
        refId: "",
      },
    });
    return this.accounts();
  }

  async cheques() {
    const rows = await this.prisma.cheque.findMany({
      include: { contact: true },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    });
    return rows.map(mapCheque);
  }

  async createCheque(dto: ChequeDto) {
    badDate(dto.dueDate);
    if (dto.contactId) {
      const contact = await this.prisma.contact.findUnique({ where: { id: dto.contactId } });
      if (!contact) throw new BadRequestException("شخص پیدا نشد");
    }
    if (dto.accountId) {
      const account = await this.prisma.account.findUnique({ where: { id: dto.accountId } });
      if (!account) throw new BadRequestException("حساب پیدا نشد");
    }
    const cheque = await this.prisma.cheque.create({
      data: {
        direction: dto.direction,
        amount: money(dto.amount),
        dueDate: dto.dueDate,
        number: dto.number?.trim() ?? "",
        bankName: dto.bankName?.trim() ?? "",
        contactId: dto.contactId ?? null,
        accountId: dto.accountId ?? null,
        note: dto.note?.trim() ?? "",
        status: "pending",
      },
      include: { contact: true },
    });
    return mapCheque(cheque);
  }

  async setChequeStatus(id: string, dto: ChequeStatusDto) {
    if (dto.date) badDate(dto.date);
    const cheque = await this.prisma.cheque.findUnique({ where: { id }, include: { contact: true } });
    if (!cheque) throw new NotFoundException("چک پیدا نشد");
    const date = dto.date ?? cheque.dueDate;
    const accountId = dto.accountId ?? cheque.accountId;
    await this.prisma.$transaction(async (tx) => {
      let posted = cheque.posted;
      if (dto.status === "cleared" && !posted) {
        if (!accountId) throw new BadRequestException("برای پاس شدن، حساب را انتخاب کنید");
        const account = await tx.account.findUnique({ where: { id: accountId } });
        if (!account) throw new BadRequestException("حساب پیدا نشد");
        await tx.txn.create({
          data: {
            accountId,
            amount: cheque.direction === "in" ? cheque.amount : -cheque.amount,
            date,
            kind: "cheque",
            description: `پاس شدن چک ${cheque.number || ""}`.trim(),
            refType: "cheque",
            refId: cheque.id,
          },
        });
        posted = true;
      } else if (dto.status !== "cleared" && posted) {
        await tx.txn.deleteMany({ where: { refType: "cheque", refId: cheque.id } });
        posted = false;
      }
      await tx.cheque.update({
        where: { id },
        data: {
          status: dto.status,
          posted,
          accountId: accountId ?? cheque.accountId,
        },
      });
    });
    const updated = await this.prisma.cheque.findUnique({ where: { id }, include: { contact: true } });
    if (!updated) throw new NotFoundException("چک پیدا نشد");
    return mapCheque(updated);
  }
}

function mapCheque(cheque: {
  id: string;
  direction: string;
  amount: number;
  dueDate: string;
  status: string;
  number: string;
  bankName: string;
  contactId: string | null;
  accountId: string | null;
  note: string;
  posted: boolean;
  contact: { name: string } | null;
}) {
  return {
    id: cheque.id,
    direction: cheque.direction,
    amount: cheque.amount,
    dueDate: cheque.dueDate,
    status: cheque.status,
    number: cheque.number,
    bankName: cheque.bankName,
    contactId: cheque.contactId,
    contactName: cheque.contact?.name ?? null,
    accountId: cheque.accountId,
    note: cheque.note,
    posted: cheque.posted,
  };
}
