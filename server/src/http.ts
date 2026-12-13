import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { assertIsoDate } from "./dates.js";

export function badDate(value: string): void {
  try {
    assertIsoDate(value);
  } catch {
    throw new BadRequestException("تاریخ نامعتبر است");
  }
}

export function assertId(id: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new BadRequestException("شناسه نامعتبر است");
  }
}

export function kg(value: number): Prisma.Decimal {
  if (!Number.isFinite(value) || value < 0) {
    throw new BadRequestException("وزن نامعتبر است");
  }
  return new Prisma.Decimal(value.toFixed(3));
}

export function money(value: number, label = "مبلغ"): number {
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000_000) {
    throw new BadRequestException(`${label} نامعتبر است`);
  }
  return Math.round(value);
}

export function lineTotal(weight: Prisma.Decimal, unitPrice: number): number {
  return weight.mul(unitPrice).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

export function asNumber(value: { toString(): string } | number | null | undefined): number {
  if (value == null) return 0;
  return Number(value.toString());
}

export function cleanColor(input?: string): string {
  if (input && /^#[0-9a-fA-F]{6}$/.test(input)) return input;
  return "#0f7a4a";
}

export async function nextNumber(
  tx: Prisma.TransactionClient,
  name: string,
  initial: number,
): Promise<number> {
  const existing = await tx.counter.findUnique({ where: { name } });
  if (!existing) {
    try {
      return (await tx.counter.create({ data: { name, value: initial } })).value;
    } catch {
      const updated = await tx.counter.update({
        where: { name },
        data: { value: { increment: 1 } },
      });
      return updated.value;
    }
  }
  const updated = await tx.counter.update({
    where: { name },
    data: { value: { increment: 1 } },
  });
  return updated.value;
}
