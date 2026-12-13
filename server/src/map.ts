import type { Prisma } from "@prisma/client";
import { asNumber } from "./http.js";
import { purchaseProfit } from "./safi-math.js";

export const loadInclude = {
  product: true,
  owner: true,
  partner: true,
  sales: { include: { customer: true } },
} satisfies Prisma.LoadInclude;

export type LoadRecord = Prisma.LoadGetPayload<{ include: typeof loadInclude }>;

export function mapPerson(person: { id: string; name: string } | null) {
  return person ? { id: person.id, name: person.name } : null;
}

export function mapLoad(load: LoadRecord) {
  const gross = load.sales.reduce((sum, sale) => sum + sale.total, 0);
  const soldCrates = load.sales.reduce((sum, sale) => sum + sale.crates, 0);
  const soldWeight = load.sales.reduce((sum, sale) => sum + asNumber(sale.weight), 0);
  const ordered = [...load.sales].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const last = ordered[ordered.length - 1];
  const costs = load.freight + load.unloading + load.scaleFee + load.tip;
  const netWeight = asNumber(load.netWeight);
  return {
    id: load.id,
    code: load.code,
    type: load.type,
    status: load.status,
    product: { id: load.product.id, name: load.product.name, color: load.product.color },
    owner: mapPerson(load.owner),
    partner: mapPerson(load.partner),
    partnerShare: load.partnerShare,
    commissionRate: load.commissionRate,
    crateCount: load.crateCount,
    netWeight,
    remainingCrates: load.remainingCrates,
    remainingWeight: asNumber(load.remainingWeight),
    freight: load.freight,
    unloading: load.unloading,
    scaleFee: load.scaleFee,
    tip: load.tip,
    advance: load.advance,
    paidOut: load.paidOut,
    purchasePrice: load.purchasePrice,
    plate: load.plate,
    date: load.date,
    weightLoss: asNumber(load.weightLoss),
    carriedToId: load.carriedToId,
    note: load.note,
    settled: load.settled,
    settledAt: load.settledAt,
    soldCrates,
    soldWeight,
    grossSales: gross,
    lastUnitPrice: last ? last.unitPrice : null,
    purchaseProfit:
      load.type === "purchase"
        ? purchaseProfit(gross, soldWeight, load.purchasePrice, costs, netWeight)
        : null,
  };
}

export function mapSale(
  sale: Prisma.SaleGetPayload<{ include: { load: { include: { product: true } }; customer: true } }>,
) {
  return {
    id: sale.id,
    invoiceNo: sale.invoiceNo,
    date: sale.date,
    loadId: sale.loadId,
    loadCode: sale.load.code,
    productName: sale.load.product.name,
    customerId: sale.customerId,
    customerName: sale.customer?.name ?? "مشتری نقدی",
    crates: sale.crates,
    weight: asNumber(sale.weight),
    unitPrice: sale.unitPrice,
    total: sale.total,
    payMethod: sale.payMethod,
    cashAmount: sale.cashAmount,
    cardAmount: sale.cardAmount,
    creditAmount: sale.creditAmount,
    note: sale.note,
  };
}
