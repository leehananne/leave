import { addDays, diffDays, type ISODate } from "./dates";

export interface DateWindow {
  depart: ISODate;
  ret: ISODate;
}

/** All (depart, return) pairs within [earliest, latest] for each trip length (ranking-algorithm.md §1). */
export function enumerateWindows(earliest: ISODate, latest: ISODate, lengths: number[]): DateWindow[] {
  const out: DateWindow[] = [];
  const span = diffDays(earliest, latest);
  for (const n of lengths) {
    for (let i = 0; i + n - 1 <= span; i++) {
      const depart = addDays(earliest, i);
      out.push({ depart, ret: addDays(depart, n - 1) });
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
