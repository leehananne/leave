import { DEFAULT_LEAVE_RULES, type LeaveRules, type LeaveYearEntry } from "./balance";

/** User settings that drive leave counting and ranking. Changing them re-ranks without refetching (R9). */
export type DeparturePolicy = "evening" | "full" | "half";
export type ReturnPolicy = "full" | "half";
export type SaturdayPolicy = "none" | "in_lieu";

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
  /** Weekdays chosen as days in lieu for Saturday holidays (only with saturdayPolicy = in_lieu). */
  inLieuDates: string[];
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
  allowlist: ["SQ", "TR", "CX", "BR", "CI", "KE", "OZ", "NH", "JL", "QR", "EK", "EY", "TK", "KL", "AF", "LH", "LX", "OS", "AY"],
  lambda: 200,
  mu: 600,
  rho: 80,
  tau: 15,
  departurePolicy: "evening",
  returnPolicy: "full",
  saturdayPolicy: "none",
  inLieuDates: [],
  diversityDays: 7,
  shortlistK: 10,
  maxStops: 1,
  theme: "auto",
};

/** Weekday departures at or after this time cost no leave under the `evening` policy (D-009). */
export const EVENING_CUTOFF = "19:00";
