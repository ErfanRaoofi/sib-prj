import { Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class CreateLoadDto {
  @IsIn(["consignment", "purchase", "partnership"])
  type!: "consignment" | "purchase" | "partnership";

  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  partnerShare?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionRate?: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  crateCount!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  @Max(1_000_000)
  netWeight!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  freight?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  unloading?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  scaleFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  tip?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  advance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  purchasePrice?: number;

  @IsOptional()
  @IsBoolean()
  payNow?: boolean;

  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  plate?: string;

  @IsString()
  date!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class UpdateLoadDto {
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  partnerShare?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  crateCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  @Max(1_000_000)
  netWeight?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  freight?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  unloading?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  scaleFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  tip?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  purchasePrice?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  plate?: string;

  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class WeightActionDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  weightLoss!: number;

  @IsString()
  date!: string;
}

export class AdvanceDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000)
  amount!: number;

  @IsUUID()
  accountId!: string;

  @IsString()
  date!: string;
}

export class CreateSaleDto {
  @IsUUID()
  loadId!: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsString()
  date!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  crates!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  @Max(1_000_000)
  weight!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  unitPrice!: number;

  @IsIn(["cash", "card", "credit", "partial"])
  payMethod!: "cash" | "card" | "credit" | "partial";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  cashAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  cardAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  creditAmount?: number;

  @IsOptional()
  @IsUUID()
  cashAccountId?: string;

  @IsOptional()
  @IsUUID()
  cardAccountId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class SettleDto {
  @IsUUID()
  accountId!: string;

  @IsString()
  date!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000)
  amount?: number;
}

export class ContactDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsBoolean()
  isOwner!: boolean;

  @IsBoolean()
  isCustomer!: boolean;

  @IsBoolean()
  isPartner!: boolean;
}

export class LedgerMoveDto {
  @IsIn(["receipt", "payment"])
  direction!: "receipt" | "payment";

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000)
  amount!: number;

  @IsUUID()
  accountId!: string;

  @IsString()
  date!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class ProductDto {
  @IsString()
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(7)
  color?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class SettingsDto {
  @IsString()
  @MaxLength(120)
  stallName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  stallNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  defaultCommission!: number;
}

export class TransferDto {
  @IsUUID()
  fromId!: string;

  @IsUUID()
  toId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000)
  amount!: number;

  @IsString()
  date!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class AccountMoveDto {
  @IsUUID()
  accountId!: string;

  @IsIn(["in", "out"])
  direction!: "in" | "out";

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000)
  amount!: number;

  @IsString()
  date!: string;

  @IsString()
  @MaxLength(300)
  description!: string;
}

export class AccountDto {
  @IsString()
  @MaxLength(80)
  name!: string;

  @IsIn(["cash_in", "cash_out", "bank", "petty"])
  kind!: "cash_in" | "cash_out" | "bank" | "petty";
}

export class ChequeDto {
  @IsIn(["in", "out"])
  direction!: "in" | "out";

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000)
  amount!: number;

  @IsString()
  dueDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankName?: string;

  @IsOptional()
  @IsUUID()
  contactId?: string;

  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ChequeStatusDto {
  @IsIn(["pending", "cleared", "bounced"])
  status!: "pending" | "cleared" | "bounced";

  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsString()
  date?: string;
}
