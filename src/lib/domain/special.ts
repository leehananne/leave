import { addDays, diffDays, toDate, toISO, type ISODate } from "./dates";
import type { SpecialLeave, SpecialRule } from "./settings";

/**
 * Leave an employer gives around a date, like birthday leave (domain-rules.md §1.6, D-025). It covers leave days
 * inside its range before annual leave does, and never adds to the annual balance.
 */

/** One year's worth of a special leave: what it's called, when it can be used, and how many days there are. */
export interface SpecialYear {
  /** `${id}@${year}`: what `Settings.specialUsed` counts against. */
  key: string;
  name: string;
  date: ISODate;
  from: ISODate;
  to: ISODate;
  days: number;
}

/** Special leave a trip uses. */
export interface SpecialUse {
  key: string;
  name: string;
  days: number;
}

/** The same day `n` months away, or that month's last day when it's shorter. */
export function shiftMonths(iso: ISODate, n: number): ISODate {
  const d = toDate(iso);
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth() + n];
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toISO(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))));
}

/** The dates a rule allows around `date`. `dates` keeps the range the person chose. */
export function specialRange(date: ISODate, rule: SpecialRule, own: { from?: ISODate; to?: ISODate } = {}): { from: ISODate; to: ISODate } {
  switch (rule) {
    case "day": return { from: date, to: date };
    case "month": {
      const from = `${date.slice(0, 7)}-01`;
      return { from, to: addDays(shiftMonths(from, 1), -1) };
    }
    case "week": return { from: addDays(date, -7), to: addDays(date, 7) };
    case "fortnight": return { from: addDays(date, -14), to: addDays(date, 14) };
    case "monthEither": return { from: shiftMonths(date, -1), to: shiftMonths(date, 1) };
    case "dates": return { from: own.from ?? date, to: own.to ?? date };
  }
}

const yearOf = (iso: ISODate) => Number(iso.slice(0, 4));

/** A special leave as it falls in `year`, or undefined when it doesn't: before its first date, or a one-off elsewhere. */
export function specialIn(s: SpecialLeave, year: number): SpecialYear | undefined {
  const n = year - yearOf(s.date);
  if (n < 0 || (n > 0 && !s.yearly)) return undefined;
  const move = (iso?: ISODate) => iso && shiftMonths(iso, 12 * n);
  const date = shiftMonths(s.date, 12 * n);
  return { key: `${s.id}@${year}`, name: s.name, date, days: s.days, ...specialRange(date, s.rule, { from: move(s.from), to: move(s.to) }) };
}

/** Every special leave usable on some day from `start` to `end`. A range can reach into the years either side. */
export function specialBetween(list: SpecialLeave[], start: ISODate, end: ISODate): SpecialYear[] {
  const out: SpecialYear[] = [];
  for (const s of list) {
    for (let y = yearOf(start) - 1; y <= yearOf(end) + 1; y++) {
      const o = specialIn(s, y);
      if (o && o.from <= end && o.to >= start) out.push(o);
    }
  }
  return out;
}

/** The one to show today: this year's until its range is over, then the next. A one-off stays as it was. */
export function nextSpecial(s: SpecialLeave, today: ISODate): SpecialYear {
  const first = yearOf(s.date);
  for (let y = Math.max(first, yearOf(today) - 1); s.yearly && y <= yearOf(today) + 2; y++) {
    const o = specialIn(s, y);
    if (o && o.to >= today) return o;
  }
  return specialIn(s, first)!;
}

/** `date` in whichever year puts it closest to `to`. Lines a birthday typed with its birth year up with the dates chosen around it. */
export function dateNear(date: ISODate, to: ISODate): ISODate {
  const n = yearOf(to) - yearOf(date);
  const away = (iso: ISODate) => Math.abs(diffDays(iso, to));
  return [n - 1, n, n + 1].map((y) => shiftMonths(date, 12 * y)).reduce((a, b) => (away(b) < away(a) ? b : a));
}

/**
 * Takes special leave off the days that still cost leave, changing `days` in place. Whole days go first, so a day
 * isn't split over two half days; where several leaves fit, the one that ends soonest is used.
 */
export function coverWithSpecial<D extends { date: ISODate; cost: number }>(days: D[], left: SpecialYear[], cover: (day: D, name: string) => void): SpecialUse[] {
  const pool = left.map((l) => ({ ...l })).sort((a, b) => a.to.localeCompare(b.to));
  const used = new Map<string, SpecialUse>();
  for (const day of days.filter((d) => d.cost > 0).sort((a, b) => b.cost - a.cost || a.date.localeCompare(b.date))) {
    for (const l of pool) {
      const n = Math.min(day.cost, l.days);
      if (n <= 0 || day.date < l.from || day.date > l.to) continue;
      day.cost -= n;
      l.days -= n;
      used.set(l.key, { key: l.key, name: l.name, days: (used.get(l.key)?.days ?? 0) + n });
      cover(day, l.name);
    }
  }
  return [...used.values()];
}
