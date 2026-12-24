import { eachDay, isWeekend, minutesOf, diffDays, type ISODate } from "./dates";
import { observedHolidayMap, publishedYears, SG_HOLIDAYS, type PublicHoliday } from "./holidays";
import { EVENING_CUTOFF, type DeparturePolicy, type ReturnPolicy, type SaturdayPolicy, type SpecialLeave } from "./settings";
import { coverWithSpecial, specialBetween, type SpecialUse } from "./special";

/** `special`: covered by special leave, so it costs no annual leave (D-025). */
export type DayKind = "leave" | "weekend" | "free" | "holiday" | "special";

export interface LeaveDay {
  date: ISODate;
  kind: DayKind;
  /** Annual leave this day costs: 0, 0.5 or 1. */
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
  /** Special leave used, on top of `leaveDays`. */
  special: SpecialUse[];
  /** Some day falls in a year MOM hasn't published holidays for yet, so leave may be overstated. */
  holidaysPending: boolean;
}

/** A weekday the employer gives off: a full day costs nothing, a half day costs half. */
export interface FreeDay {
  date: ISODate;
  portion: 1 | 0.5;
  name: string;
}

export interface LeaveOptions {
  holidays?: PublicHoliday[];
  departurePolicy?: DeparturePolicy;
  returnPolicy?: ReturnPolicy;
  saturdayPolicy?: SaturdayPolicy;
  /** Weekdays the employer gives off for Saturday holidays (`company` policy). */
  inLieuDates?: ISODate[];
  /** Employer days off: Christmas Eve afternoon, a company holiday (domain-rules.md §1.3). */
  freeDays?: FreeDay[];
  /** Leave given around a date, like birthday leave. It covers leave days inside its range. */
  special?: SpecialLeave[];
  /** How much of it booked trips have used, by `SpecialYear.key`. */
  specialUsed?: Record<string, number>;
  /** Local departure time "HH:MM" of the chosen itinerary. Unknown → no evening discount. */
  departTime?: string;
}

/**
 * Leave counting on the Singapore calendar (domain-rules.md §2).
 * A weekday that is not an observed public holiday costs a leave day; the departure and
 * return days are then adjusted by policy, and special leave covers what it can of the rest. Pure and deterministic.
 */
export function countLeave(depart: ISODate, ret: ISODate, opts: LeaveOptions = {}): LeaveResult {
  const {
    holidays = SG_HOLIDAYS,
    departurePolicy = "evening",
    returnPolicy = "full",
    saturdayPolicy = "pay",
    inLieuDates = [],
    freeDays = [],
    special = [],
    specialUsed = {},
    departTime,
  } = opts;
  if (diffDays(depart, ret) < 0) throw new RangeError(`return ${ret} is before depart ${depart}`);

  const ph = observedHolidayMap(holidays);
  const inLieu = new Set(saturdayPolicy === "company" ? inLieuDates : []);
  const free = new Map(freeDays.map((f) => [f.date, f]));
  const published = publishedYears(holidays);

  const days: LeaveDay[] = eachDay(depart, ret).map((date) => {
    const holidayName = ph.get(date);
    if (holidayName && !isWeekend(date)) return { date, kind: "holiday", cost: 0, holidayName };
    if (isWeekend(date)) return { date, kind: holidayName ? "holiday" : "weekend", cost: 0, holidayName };
    if (inLieu.has(date)) return { date, kind: "holiday", cost: 0, holidayName: "Day in lieu" };
    const f = free.get(date);
    if (f?.portion === 1) return { date, kind: "free", cost: 0, holidayName: f.name };
    if (f) return { date, kind: "leave", cost: 0.5, holidayName: f.name };
    return { date, kind: "leave", cost: 1 };
  });

  const first = days[0];
  if (first.kind === "leave") {
    if (departurePolicy === "half") first.cost = Math.min(first.cost, 0.5);
    else if (departurePolicy === "evening" && departTime && minutesOf(departTime) >= minutesOf(EVENING_CUTOFF)) {
      first.cost = 0;
      first.kind = "free";
    }
  }
  const last = days[days.length - 1];
  if (days.length > 1 && last.kind === "leave" && returnPolicy === "half") last.cost = Math.min(last.cost, 0.5);

  const left = specialBetween(special, depart, ret).map((l) => ({ ...l, days: l.days - (specialUsed[l.key] ?? 0) }));
  const used = coverWithSpecial(days, left, (day, name) => {
    if (day.cost > 0) return;
    day.kind = "special";
    day.holidayName = name;
  });

  const leaveDays = days.reduce((s, d) => s + d.cost, 0);
  const daysOff = days.length;
  return {
    leaveDays,
    daysOff,
    efficiency: daysOff / Math.max(leaveDays, 0.5),
    days,
    holidaysCovered: days.filter((d) => d.holidayName && ph.get(d.date) === d.holidayName).map((d) => d.holidayName!),
    special: used,
    holidaysPending: days.some((d) => !published.has(Number(d.date.slice(0, 4)))),
  };
}
