export const TYPE_LABEL: Record<string, string> = {
  consignment: 'حق‌العملی',
  purchase: 'خرید قطعی',
  partnership: 'شراکتی',
};

export const PAY_LABEL: Record<string, string> = {
  cash: 'نقدی',
  card: 'کارتخوان',
  credit: 'نسیه',
  partial: 'ترکیبی',
};

export const STATUS_LABEL: Record<string, string> = {
  active: 'فعال',
  carried: 'منتقل‌شده',
  closed: 'بسته‌شده',
};

export const ACCOUNT_LABEL: Record<string, string> = {
  cash_in: 'صندوق داخل',
  cash_out: 'صندوق بیرون',
  bank: 'حساب بانکی',
  petty: 'تنخواه',
};

export const CHEQUE_STATUS: Record<string, string> = {
  pending: 'در جریان',
  cleared: 'پاس شده',
  bounced: 'برگشتی',
};

const moneyFmt = new Intl.NumberFormat('fa-IR');
const kiloFmt = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const plainFmt = new Intl.NumberFormat('fa-IR', { useGrouping: false });

export function toman(value: number): string {
  return moneyFmt.format(Math.round(value || 0));
}

export function kilo(value: number): string {
  return kiloFmt.format(value || 0);
}

export function plain(value: number): string {
  return plainFmt.format(value || 0);
}

export function balanceWord(value: number): string {
  if (value > 0) return 'بدهکار';
  if (value < 0) return 'بستانکار';
  return 'تسویه';
}

export function parseAmount(raw: string): number | null {
  let text = raw.trim();
  if (!text) return null;
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  text = text.replace(/[۰-۹]/g, (ch) => String(fa.indexOf(ch)));
  text = text.replace(/[٠-٩]/g, (ch) => String(ar.indexOf(ch)));
  text = text.replace(/[٬،,\s]/g, '').replace('٫', '.');
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function inputText(event: Event): string {
  return (event.target as HTMLInputElement).value;
}

export function inputChecked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}

export function errorText(error: unknown): string {
  if (error && typeof error === 'object' && 'error' in error) {
    const body = (error as { error?: { message?: string } | string }).error;
    if (typeof body === 'string' && body.trim()) return body;
    if (body && typeof body === 'object' && body.message) return body.message;
  }
  return 'ارتباط با سرور برقرار نشد';
}
