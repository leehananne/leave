import { addDays, diffDays, type ISODate } from "./dates";
import { missesNoSchool } from "./school";

export interface DateWindow {
  depart: ISODate;
  ret: ISODate;
}

/** What a trip searches: its dates, lengths, departure months, and whether someone going can't miss school. */
export interface WindowSearch {
  earliest: ISODate;
  latest: ISODate;
  lengths: number[];
  months?: number[];
  schoolHolidays?: boolean;
}

/** Every window a trip considers: enumerateWindows, minus the ones that miss school when that matters (D-020). */
export function windowsFor(t: WindowSearch): DateWindow[] {
  const all = enumerateWindows(t.earliest, t.latest, t.lengths, t.months);
  return t.schoolHolidays ? all.filter(missesNoSchool) : all;
}

/** All (depart, return) pairs within [earliest, latest] for each trip length (ranking-algorithm.md §1). */
export function enumerateWindows(earliest: ISODate, latest: ISODate, lengths: number[], months?: number[]): DateWindow[] {
  const out: DateWindow[] = [];
  const span = diffDays(earliest, latest);
  // Optional departure months (1–12): a trip can leave in Oct and Feb without searching the months between.
  const leaves = months?.length ? (d: ISODate) => months.includes(Number(d.slice(5, 7))) : () => true;
  for (const n of lengths) {
    for (let i = 0; i + n - 1 <= span; i++) {
      const depart = addDays(earliest, i);
      if (leaves(depart)) out.push({ depart, ret: addDays(depart, n - 1) });
    }
  }
  return out;
}

export function windowsOverlap(a: DateWindow, b: DateWindow): boolean {
  return a.depart <= b.ret && b.depart <= a.ret;
}

export function windowKey(w: DateWindow): string {
  return `${w.depart}_${w.ret}`;
}
