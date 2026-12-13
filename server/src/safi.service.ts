import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { SettleDto } from "./dto.js";
import { asNumber, badDate, money } from "./http.js";
import { formatJalali, toman } from "./jalali.js";
import { loadInclude, mapLoad, type LoadRecord } from "./map.js";
import { PrismaService } from "./prisma.service.js";
import { computeSafi, type LoadType } from "./safi-math.js";

@Injectable()
export class SafiService {
  constructor(private readonly prisma: PrismaService) {}

  async statement(id: string) {
    const load = await this.prisma.load.findUnique({ where: { id }, include: loadInclude });
    if (!load) throw new NotFoundException("بار پیدا نشد");
    const stall = await this.prisma.setting.findUnique({ where: { id: 1 } });
    return this.build(load, stall);
  }

  async settle(id: string, dto: SettleDto) {
    badDate(dto.date);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Load" WHERE id = ${id}::uuid FOR UPDATE`;
      const load = await tx.load.findUnique({ where: { id }, include: loadInclude });
      if (!load) throw new NotFoundException("بار پیدا نشد");
      const result = this.numbers(load);
      if (!result.applicable) throw new BadRequestException("برای خرید قطعی برگ صافی صادر نمی‌شود");
      if (result.remaining <= 0) throw new BadRequestException("مبلغ قابل پرداختی باقی نمانده است");
      const amount = money(dto.amount ?? result.remaining, "مبلغ پرداخت");
      if (amount > result.remaining) throw new BadRequestException("مبلغ از مانده صافی بیشتر است");
      const account = await tx.account.findUnique({ where: { id: dto.accountId } });
      if (!account) throw new BadRequestException("حساب صندوق پیدا نشد");
      const payee = load.type === "partnership" ? load.partner : load.owner;
      const who = payee?.name ?? "صاحب بار";
      await tx.txn.create({
        data: {
          accountId: account.id,
          amount: -amount,
          date: dto.date,
          kind: "safi_payout",
          description: `صافی بار ${load.code} ${load.product.name} — ${who}`,
          refType: "load",
          refId: load.id,
        },
      });
      const paidOut = load.paidOut + amount;
      await tx.load.update({
        where: { id },
        data: {
          paidOut,
          settled: paidOut >= result.payable,
          settledAt: paidOut >= result.payable ? dto.date : load.settledAt,
          payoutAccountId: account.id,
        },
      });
    });
    return this.statement(id);
  }

  private numbers(load: LoadRecord) {
    const gross = load.sales.reduce((sum, sale) => sum + sale.total, 0);
    return computeSafi({
      type: load.type as LoadType,
      commissionRate: load.commissionRate,
      partnerShare: load.partnerShare,
      freight: load.freight,
      unloading: load.unloading,
      scaleFee: load.scaleFee,
      tip: load.tip,
      advance: load.advance,
      paidOut: load.paidOut,
      gross,
    });
  }

  private build(
    load: LoadRecord,
    stall: { stallName: string; stallNumber: string; phone: string } | null,
  ) {
    const result = this.numbers(load);
    const payee = load.type === "partnership" ? load.partner : load.owner;
    const sales = [...load.sales]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((sale) => ({
        invoiceNo: sale.invoiceNo,
        date: sale.date,
        customerName: sale.customer?.name ?? "مشتری نقدی",
        crates: sale.crates,
        weight: asNumber(sale.weight),
        unitPrice: sale.unitPrice,
        total: sale.total,
      }));
    return {
      ...result,
      load: mapLoad(load),
      sales,
      partnerShare: load.partnerShare,
      payee: payee ? { id: payee.id, name: payee.name } : null,
      stallName: stall?.stallName ?? "",
      stallNumber: stall?.stallNumber ?? "",
      phone: stall?.phone ?? "",
      sms: result.applicable ? this.sms(load, result, payee?.name ?? "", stall?.stallName ?? "") : "",
    };
  }

  private sms(
    load: LoadRecord,
    result: ReturnType<typeof computeSafi>,
    payeeName: string,
    stallName: string,
  ): string {
    const lines = [
      `صافی بار ${new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(load.code)}`,
      stallName,
      `${load.product.name} — ${payeeName}`,
      `تاریخ بار: ${formatJalali(load.date)}`,
      `فروش ناخالص: ${toman(result.gross)}`,
      `کارمزد حجره (${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(load.commissionRate)}٪): ${toman(result.commission)}`,
    ];
    const costs: Array<[string, number]> = [
      ["کرایه حمل", result.freight],
      ["تخلیه", result.unloading],
      ["باسکول", result.scaleFee],
      ["انعام", result.tip],
    ];
    for (const [label, amount] of costs) {
      if (amount > 0) lines.push(`${label}: ${toman(amount)}`);
    }
    if (result.partnerShareAmount != null) {
      lines.push(
        `سهم شریک (${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(load.partnerShare)}٪): ${toman(result.partnerShareAmount)}`,
      );
    }
    if (result.advance > 0) lines.push(`مساعده: ${toman(result.advance)}`);
    lines.push(`مبلغ صافی قابل پرداخت: ${toman(result.payable)}`);
    if (result.paidOut > 0) lines.push(`پرداخت‌شده: ${toman(result.paidOut)}`);
    lines.push(`مانده: ${toman(result.remaining)}`);
    return lines.join("\n");
  }
}
