import { eachDay, isWeekend, minutesOf, diffDays, type ISODate } from "./dates";
import { observedHolidayMap, SG_HOLIDAYS, type PublicHoliday } from "./holidays";
import { EVENING_CUTOFF, type DeparturePolicy, type ReturnPolicy, type SaturdayPolicy } from "./settings";

export type DayKind = "leave" | "weekend" | "free" | "holiday";

export interface LeaveDay {
  date: ISODate;
  kind: DayKind;
  /** Leave this day costs: 0, 0.5 or 1. */
  cost: number;
  holidayName?: string;
}

export interface LeaveResult {
  leaveDays: number;
  daysOff: number;
  /** Days off per leave day (domain-rules.md §2: divides by max(L, 0.5)). */
  efficiency: number;
  days: LeaveDay[];
  holidaysCovered: string[];
}

export interface LeaveOptions {
  holidays?: PublicHoliday[];
  departurePolicy?: DeparturePolicy;
  returnPolicy?: ReturnPolicy;
  saturdayPolicy?: SaturdayPolicy;
  inLieuDates?: ISODate[];
  /** Local departure time "HH:MM" of the chosen itinerary. Unknown → no evening discount. */
  departTime?: string;
}

/**
 * Leave counting on the Singapore calendar (domain-rules.md §2).
 * A weekday that is not an observed public holiday costs a leave day; the departure and
 * return days are then adjusted by policy. Pure and deterministic.
 */
export function countLeave(depart: ISODate, ret: ISODate, opts: LeaveOptions = {}): LeaveResult {
  const {
    holidays = SG_HOLIDAYS,
    departurePolicy = "evening",
    returnPolicy = "full",
    saturdayPolicy = "none",
    inLieuDates = [],
    departTime,
  } = opts;
  if (diffDays(depart, ret) < 0) throw new RangeError(`return ${ret} is before depart ${depart}`);

  const ph = observedHolidayMap(holidays);
  const inLieu = new Set(saturdayPolicy === "in_lieu" ? inLieuDates : []);

  const days: LeaveDay[] = eachDay(depart, ret).map((date) => {
    const holidayName = ph.get(date);
    if (holidayName && !isWeekend(date)) return { date, kind: "holiday", cost: 0, holidayName };
    if (isWeekend(date)) return { date, kind: holidayName ? "holiday" : "weekend", cost: 0, holidayName };
    if (inLieu.has(date)) return { date, kind: "holiday", cost: 0, holidayName: "Day in lieu" };
    return { date, kind: "leave", cost: 1 };
  });

  const first = days[0];
  if (first.kind === "leave") {
    if (departurePolicy === "half") first.cost = 0.5;
    else if (departurePolicy === "evening" && departTime && minutesOf(departTime) >= minutesOf(EVENING_CUTOFF)) {
      first.cost = 0;
      first.kind = "free";
    }
  }
  const last = days[days.length - 1];
  if (days.length > 1 && last.kind === "leave" && returnPolicy === "half") last.cost = 0.5;

  const leaveDays = days.reduce((s, d) => s + d.cost, 0);
  const daysOff = days.length;
  return {
    leaveDays,
    daysOff,
    efficiency: daysOff / Math.max(leaveDays, 0.5),
    days,
    holidaysCovered: days.filter((d) => d.holidayName && d.holidayName !== "Day in lieu").map((d) => d.holidayName!),
  };
}
