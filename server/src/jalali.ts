import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const jalaali = require("jalaali-js") as {
  toJalaali: (gy: number, gm: number, gd: number) => { jy: number; jm: number; jd: number };
  toGregorian: (jy: number, jm: number, jd: number) => { gy: number; gm: number; gd: number };
};

const MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

const faNumber = new Intl.NumberFormat("fa-IR");

export function fa(value: number): string {
  return faNumber.format(Math.round(value));
}

export function toman(value: number): string {
  return `${fa(value)} تومان`;
}

export function formatJalali(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const j = jalaali.toJalaali(year, month, day);
  const dayText = new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(j.jd);
  const yearText = new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(j.jy);
  return `${dayText} ${MONTHS[j.jm - 1] ?? ""} ${yearText}`;
}
