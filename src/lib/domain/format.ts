import { toDate, weekday, type ISODate } from "./dates";

/** Copy rules from the design system README ("Content fundamentals"). */

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** S$1,240 — no space, comma thousands, no decimals. Indicative prices get "~". */
export function sgd(n: number, indicative = false): string {
  return `${indicative ? "~" : ""}S$${amount(n)}`;
}

export function amount(n: number): string {
  return Math.round(n).toLocaleString("en-SG");
}

export function monthShort(m: number): string {
  return MON[m];
}

/** "Fri 12 Dec" (+ year when asked). */
export function fmtDate(iso: ISODate, withYear = false): string {
  const d = toDate(iso);
  return `${DOW[weekday(iso)]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ""}`;
}

/** "Fri 19 – Thu 25 Nov", or "Fri 26 Nov – Thu 2 Dec" across months. */
export function fmtRange(a: ISODate, b: ISODate, withYear = false): string {
  const da = toDate(a);
  const db = toDate(b);
  const sameMonth = da.getUTCMonth() === db.getUTCMonth() && da.getUTCFullYear() === db.getUTCFullYear();
  const left = sameMonth ? `${DOW[weekday(a)]} ${da.getUTCDate()}` : fmtDate(a);
  return `${left} – ${fmtDate(b, withYear)}`;
}

/** Single-letter weekday for pip strips. */
export function dowLetter(iso: ISODate): string {
  return DOW[weekday(iso)][0];
}

export function dowShort(iso: ISODate): string {
  return DOW[weekday(iso)];
}

/** 580 → "9 h 40". Always labelled "flight", never "duration". */
export function flightTime(min: number): string {
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

/** "2 h ago" / "3 d ago". */
export function ago(iso: string, now: Date): string {
  const h = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return "just now";
  if (h < 48) return `${Math.floor(h)} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

export function dayWord(n: number): string {
  return n === 1 ? "day" : "days";
}

/** Efficiency to one decimal place: 1.75 → "1.8". */
export function oneDp(x: number): string {
  return (Math.round(x * 10) / 10).toFixed(1);
}

/** 4 or 0.5 → "4" / "0.5". */
export function num(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(1);
}
