export type LoadType = "consignment" | "purchase" | "partnership";

export interface SafiInput {
  type: LoadType;
  commissionRate: number;
  partnerShare: number;
  freight: number;
  unloading: number;
  scaleFee: number;
  tip: number;
  advance: number;
  paidOut: number;
  gross: number;
}

export interface SafiResult {
  applicable: boolean;
  gross: number;
  commission: number;
  freight: number;
  unloading: number;
  scaleFee: number;
  tip: number;
  costs: number;
  advance: number;
  netAfterHouse: number;
  partnerShareAmount: number | null;
  payable: number;
  paidOut: number;
  remaining: number;
}

export function computeSafi(input: SafiInput): SafiResult {
  const gross = input.gross;
  const freight = input.freight;
  const unloading = input.unloading;
  const scaleFee = input.scaleFee;
  const tip = input.tip;
  const costs = freight + unloading + scaleFee + tip;
  const advance = input.advance;
  const paidOut = input.paidOut;
  const base = {
    gross,
    freight,
    unloading,
    scaleFee,
    tip,
    costs,
    advance,
    paidOut,
  };

  if (input.type === "purchase") {
    return {
      ...base,
      applicable: false,
      commission: 0,
      netAfterHouse: gross - costs,
      partnerShareAmount: null,
      payable: 0,
      remaining: 0,
    };
  }

  const commission = Math.round((gross * input.commissionRate) / 100);
  const netAfterHouse = gross - commission - costs;

  if (input.type === "partnership") {
    const partnerShareAmount = Math.round((netAfterHouse * input.partnerShare) / 100);
    const payable = partnerShareAmount - advance;
    return {
      ...base,
      applicable: true,
      commission,
      netAfterHouse,
      partnerShareAmount,
      payable,
      remaining: payable - paidOut,
    };
  }

  const payable = netAfterHouse - advance;
  return {
    ...base,
    applicable: true,
    commission,
    netAfterHouse,
    partnerShareAmount: null,
    payable,
    remaining: payable - paidOut,
  };
}

export function purchaseProfit(
  gross: number,
  soldWeight: number,
  purchasePrice: number,
  costs: number,
  netWeight: number,
): number {
  const goods = Math.round(soldWeight * purchasePrice);
  const allocated = netWeight > 0 ? Math.round((costs * soldWeight) / netWeight) : 0;
  return gross - goods - allocated;
}
