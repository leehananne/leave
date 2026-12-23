import { eachDay, isWeekend, type ISODate } from "./dates";
import { observedHolidayMap } from "./holidays";
import type { DateWindow } from "./windows";

/**
 * Singapore school calendar (MOE press releases, 30 Jul 2025 and 14 Jul 2026): the vacations primary and secondary
 * schools share. MOE publishes one year at a time, usually by August. Kindergartens and JCs differ by a few days.
 */
export interface SchoolVacation {
  name: string;
  from: ISODate;
  to: ISODate;
}

export const SCHOOL_VACATIONS: SchoolVacation[] = [
  { name: "year-end", from: "2026-11-21", to: "2027-01-03" }, // term 1 starts Mon 4 Jan 2027
  { name: "March", from: "2027-03-13", to: "2027-03-21" },
  { name: "June", from: "2027-05-29", to: "2027-06-27" },
  { name: "September", from: "2027-09-04", to: "2027-09-12" },
  { name: "year-end", from: "2027-11-20", to: "2027-12-31" },
];

/** Days off for schools only: Youth Day, the day after National Day, Teachers' Day. Children's Day is primary only, so it's left out. */
const SCHOOL_DAYS_OFF: ISODate[] = ["2027-07-05", "2027-08-10", "2027-09-03"];

/** Last day MOE's published calendar covers. After it, no date can be called a school holiday. */
export const SCHOOL_CALENDAR_UNTIL: ISODate = "2027-12-31";

const PUBLIC = observedHolidayMap();

export const isSchoolDay = (d: ISODate): boolean =>
  !isWeekend(d) && !PUBLIC.has(d) && !SCHOOL_DAYS_OFF.includes(d) && !SCHOOL_VACATIONS.some((v) => v.from <= d && d <= v.to);

/** Whether a window misses no school: every day is in a vacation, on a weekend or a holiday. False past the published calendar. */
export const missesNoSchool = (w: DateWindow): boolean => w.ret <= SCHOOL_CALENDAR_UNTIL && !eachDay(w.depart, w.ret).some(isSchoolDay);

/** The vacations these windows fall in: ["June", "September"]. Windows between vacations (a long weekend) add nothing. */
export function vacationsOf(windows: DateWindow[]): string[] {
  const hit = SCHOOL_VACATIONS.filter((v) => windows.some((w) => w.depart <= v.to && v.from <= w.ret));
  return [...new Set(hit.map((v) => v.name))];
}
