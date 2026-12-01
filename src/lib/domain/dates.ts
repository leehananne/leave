/** ISO calendar dates ('YYYY-MM-DD') handled in UTC so results never depend on the device time zone. */
export type ISODate = string;

const DAY_MS = 86_400_000;

export function toDate(iso: ISODate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISO(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: ISODate, n: number): ISODate {
  return toISO(new Date(toDate(iso).getTime() + n * DAY_MS));
}

/** Whole days from a to b (b − a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(iso: ISODate): number {
  return toDate(iso).getUTCDay();
}

export function isWeekend(iso: ISODate): boolean {
  const d = weekday(iso);
  return d === 0 || d === 6;
}

/** Inclusive list of dates from start to end. */
export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let i = 0, n = diffDays(start, end); i <= n; i++) out.push(addDays(start, i));
  return out;
}

/** "HH:MM" → minutes after midnight. */
export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
