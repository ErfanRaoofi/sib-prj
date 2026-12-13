export interface Stall {
  stallName: string;
  stallNumber: string;
  phone: string;
  address: string;
  defaultCommission: number;
  sampleData: boolean;
}

export interface Product {
  id: string;
  name: string;
  color: string;
  active: boolean;
  sortOrder: number;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  note: string;
  isOwner: boolean;
  isCustomer: boolean;
  isPartner: boolean;
  balance: number;
}

export interface LedgerLine {
  date: string;
  description: string;
  amount: number;
  kind: string;
  running: number;
}

export interface ContactDetail extends Contact {
  ledger: LedgerLine[];
}

export interface Account {
  id: string;
  name: string;
  kind: string;
  sortOrder: number;
  balance: number;
}

export interface Txn {
  id: string;
  amount: number;
  date: string;
  kind: string;
  description: string;
}

export interface Load {
  id: string;
  code: number;
  type: 'consignment' | 'purchase' | 'partnership';
  status: 'active' | 'closed' | 'carried';
  product: { id: string; name: string; color: string };
  owner: { id: string; name: string } | null;
  partner: { id: string; name: string } | null;
  partnerShare: number;
  commissionRate: number;
  crateCount: number;
  netWeight: number;
  remainingCrates: number;
  remainingWeight: number;
  freight: number;
  unloading: number;
  scaleFee: number;
  tip: number;
  advance: number;
  paidOut: number;
  purchasePrice: number;
  plate: string;
  date: string;
  weightLoss: number;
  carriedToId: string | null;
  note: string;
  settled: boolean;
  settledAt: string | null;
  soldCrates: number;
  soldWeight: number;
  grossSales: number;
  lastUnitPrice: number | null;
  purchaseProfit: number | null;
}

export interface Sale {
  id: string;
  invoiceNo: number;
  date: string;
  loadId: string;
  loadCode: number;
  productName: string;
  customerId: string | null;
  customerName: string;
  crates: number;
  weight: number;
  unitPrice: number;
  total: number;
  payMethod: string;
  cashAmount: number;
  cardAmount: number;
  creditAmount: number;
  note: string;
}

export interface Invoice {
  invoiceNo: number;
  date: string;
  customerName: string;
  productName: string;
  crates: number;
  weight: number;
  unitPrice: number;
  total: number;
  payMethod: string;
  cashAmount: number;
  cardAmount: number;
  creditAmount: number;
  stallName: string;
  stallNumber: string;
  phone: string;
  address: string;
}

export interface SafiSale {
  invoiceNo: number;
  date: string;
  customerName: string;
  crates: number;
  weight: number;
  unitPrice: number;
  total: number;
}

export interface Safi {
  applicable: boolean;
  load: Load;
  sales: SafiSale[];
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
  partnerShare: number;
  payable: number;
  paidOut: number;
  remaining: number;
  payee: { id: string; name: string } | null;
  sms: string;
  stallName: string;
  stallNumber: string;
  phone: string;
}

export interface Cheque {
  id: string;
  direction: string;
  amount: number;
  dueDate: string;
  status: string;
  number: string;
  bankName: string;
  contactId: string | null;
  contactName: string | null;
  accountId: string | null;
  note: string;
  posted: boolean;
}

export interface Dashboard {
  today: string;
  weekday: string;
  stall: Stall;
  sales: { total: number; cash: number; card: number; credit: number; count: number };
  active: { count: number; crates: number; weight: number; loads: Load[] };
  accounts: Account[];
  cheques: Cheque[];
  recentSales: Sale[];
}
