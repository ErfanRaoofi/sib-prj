import { Injectable } from "@nestjs/common";
import { tehranToday, weekdayFa } from "./dates.js";
import { loadInclude, mapLoad } from "./map.js";
import { mapSale } from "./map.js";
import { PrismaService } from "./prisma.service.js";
import { TreasuryService } from "./treasury.service.js";

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly treasury: TreasuryService,
  ) {}

  async today() {
    const today = tehranToday();
    const [stall, sales, loads, accounts, cheques] = await Promise.all([
      this.prisma.setting.findUnique({ where: { id: 1 } }),
      this.prisma.sale.findMany({
        where: { date: today },
        include: { load: { include: { product: true } }, customer: true },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.load.findMany({
        where: { status: "active" },
        include: loadInclude,
        orderBy: { code: "desc" },
      }),
      this.treasury.accounts(),
      this.prisma.cheque.findMany({
        where: { status: "pending" },
        include: { contact: true },
        orderBy: { dueDate: "asc" },
        take: 6,
      }),
    ]);
    const mappedLoads = loads.map(mapLoad);
    return {
      today,
      weekday: weekdayFa(today),
      stall: {
        stallName: stall?.stallName ?? "",
        stallNumber: stall?.stallNumber ?? "",
        phone: stall?.phone ?? "",
        address: stall?.address ?? "",
        defaultCommission: stall?.defaultCommission ?? 8,
        sampleData: stall?.sampleData ?? false,
      },
      sales: {
        total: sales.reduce((sum, sale) => sum + sale.total, 0),
        cash: sales.reduce((sum, sale) => sum + sale.cashAmount, 0),
        card: sales.reduce((sum, sale) => sum + sale.cardAmount, 0),
        credit: sales.reduce((sum, sale) => sum + sale.creditAmount, 0),
        count: sales.length,
      },
      active: {
        count: mappedLoads.length,
        crates: mappedLoads.reduce((sum, load) => sum + load.remainingCrates, 0),
        weight: mappedLoads.reduce((sum, load) => sum + load.remainingWeight, 0),
        loads: mappedLoads.slice(0, 6),
      },
      accounts,
      cheques: cheques.map((cheque) => ({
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
      })),
      recentSales: sales.slice(0, 8).map(mapSale),
    };
  }
}
