import { DEFAULT_LEAVE_RULES, type LeaveRules, type LeaveYearEntry } from "./balance";

/** User settings that drive leave counting and ranking. Changing them re-ranks without refetching (R9). */
export type DeparturePolicy = "evening" | "full" | "half";
export type ReturnPolicy = "full" | "half";
/**
 * When a public holiday falls on a Saturday (a non-working day), the Employment Act gives a day off or a day's pay;
 * the employer picks which (D-006). `pay`: no change to leave. `company`: the employer names the weekday off.
 * `choose`: the person picks the day, so it adds one day to their balance.
 */
export type SaturdayPolicy = "pay" | "company" | "choose";

/** A day off the employer gives on top of public holidays (domain-rules.md §1.3). */
export type ExtraDayOff =
  | { id: string; name: string; kind: "fixed"; date: string; /** 1 = full day, 0.5 = half day. */ portion: 1 | 0.5 }
  | { id: string; name: string; kind: "floating"; /** Leave year it belongs to. */ year: number; days: number }
  | SpecialLeave;

/** When a special leave can be used, around its date. `dates` is a range the person picked. */
export type SpecialRule = "day" | "month" | "week" | "fortnight" | "monthEither" | "dates";

/** Leave given around a date, like birthday leave: used before annual leave, and only near that date (D-025). */
export interface SpecialLeave {
  id: string;
  name: string;
  kind: "special";
  date: string;
  days: number;
  rule: SpecialRule;
  /** With `dates` only: the first and last day it can be used. */
  from?: string;
  to?: string;
  /** Comes round again on the same date every year. */
  yearly: boolean;
}

/** A public holiday the person added before MOM's dataset has it (e.g. Polling Day). */
export interface UserHoliday {
  date: string;
  name: string;
}

export interface Settings {
  homeAirport: string;
  /** Entitlement, carry-over, leave-year start and reserve (domain-rules.md §5). */
  leave: LeaveRules;
  /** What the person has told us about each leave year, keyed by the year it starts in. */
  leaveYears: Record<string, LeaveYearEntry>;
  allowlist: string[];
  /** λ — SGD value of one leave day. */
  lambda: number;
  /** μ — SGD gap between perfect and worst season. */
  mu: number;
  /** ρ — SGD per stop. */
  rho: number;
  /** τ — SGD per hour above the fastest valid itinerary. */
  tau: number;
  departurePolicy: DeparturePolicy;
  returnPolicy: ReturnPolicy;
  saturdayPolicy: SaturdayPolicy;
  /** With `company`: Saturday holiday date → the weekday the employer gives off instead. */
  inLieu: Record<string, string>;
  extraDaysOff: ExtraDayOff[];
  /** Special leave booked trips have already used, by `SpecialYear.key`. Worked out by `afterBookings`; never saved. */
  specialUsed?: Record<string, number>;
  userHolidays: UserHoliday[];
  /** Δ — minimum days between top-3 departures. */
  diversityDays: number;
  shortlistK: number;
  maxStops: number;
  theme: "auto" | "light" | "dark";
}

export const DEFAULT_SETTINGS: Settings = {
  homeAirport: "SIN",
  leave: DEFAULT_LEAVE_RULES,
  leaveYears: {},
  // Every airline starts off: the person picks the ones they fly (D-021).
  allowlist: [],
  lambda: 200,
  mu: 600,
  rho: 80,
  tau: 15,
  departurePolicy: "evening",
  returnPolicy: "full",
  saturdayPolicy: "pay",
  inLieu: {},
  extraDaysOff: [],
  userHolidays: [],
  diversityDays: 7,
  shortlistK: 10,
  maxStops: 1,
  theme: "auto",
};

/** Weekday departures at or after this time cost no leave under the `evening` policy (D-009). */
export const EVENING_CUTOFF = "19:00";
