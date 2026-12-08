import { DEFAULT_SETTINGS, type ExtraDayOff, type LeaveYearEntry, type Settings, type UserHoliday } from "@/lib/domain";

/**
 * Settings ↔ the `settings`, `leave_years`, `extra_days_off` and `user_holidays` tables
 * (supabase/migrations 0001–0004). Pure mapping; the reads and the save_settings() call live in settings-store.
 */

export interface SettingsRow {
  home_airport: string;
  annual_leave: number;
  allowlist: string[];
  lambda: number;
  mu: number;
  rho: number;
  tau: number;
  saturday_ph_policy: Settings["saturdayPolicy"];
  in_lieu: Record<string, string>;
  departure_day_policy: Settings["departurePolicy"];
  return_day_policy: Settings["returnPolicy"];
  diversity_days: number;
  shortlist_k: number;
  max_stops: number;
  leave_year_start_month: number;
  carry_cap: number | null;
  carry_expiry: string | null;
  leave_reserve: number;
  theme: Settings["theme"];
  onboarded_at: string | null;
}

export interface LeaveYearRow {
  year: number;
  entitlement: number | null;
  carried_in: number | null;
  taken: number;
  taken_as_of: string | null;
  adjustment: number;
}

export interface ExtraDayOffRow {
  id: string;
  name: string;
  kind: ExtraDayOff["kind"];
  date: string | null;
  portion: number | null;
  year: number | null;
  days: number | null;
}

export type UserHolidayRow = UserHoliday;

export interface SettingsPayload {
  settings: SettingsRow;
  leave_years: LeaveYearRow[];
  extra_days_off: ExtraDayOffRow[];
  user_holidays: UserHolidayRow[];
}

/** The argument to save_settings(). `onboardedAt` is only ever set, never cleared, by the database. */
export function toPayload(s: Settings, onboardedAt: string | null): SettingsPayload {
  return {
    settings: {
      home_airport: s.homeAirport,
      annual_leave: s.leave.entitlement,
      allowlist: s.allowlist,
      lambda: s.lambda,
      mu: s.mu,
      rho: s.rho,
      tau: s.tau,
      saturday_ph_policy: s.saturdayPolicy,
      in_lieu: s.inLieu,
      departure_day_policy: s.departurePolicy,
      return_day_policy: s.returnPolicy,
      diversity_days: s.diversityDays,
      shortlist_k: s.shortlistK,
      max_stops: s.maxStops,
      leave_year_start_month: s.leave.yearStartMonth,
      carry_cap: s.leave.carryCap,
      carry_expiry: s.leave.carryExpiry,
      leave_reserve: s.leave.reserve,
      theme: s.theme,
      onboarded_at: onboardedAt,
    },
    leave_years: Object.entries(s.leaveYears).map(([year, e]) => ({
      year: Number(year),
      entitlement: e.entitlement ?? null,
      carried_in: e.carriedIn ?? null,
      taken: e.taken,
      taken_as_of: e.asOf ?? null,
      adjustment: e.adjustment,
    })),
    extra_days_off: s.extraDaysOff.map((e) =>
      e.kind === "fixed"
        ? { id: e.id, name: e.name, kind: e.kind, date: e.date, portion: e.portion, year: null, days: null }
        : { id: e.id, name: e.name, kind: e.kind, date: null, portion: null, year: e.year, days: e.days },
    ),
    user_holidays: s.userHolidays.map((h) => ({ date: h.date, name: h.name })),
  };
}

const n = (v: unknown, fallback: number) => (v == null || v === "" || Number.isNaN(Number(v)) ? fallback : Number(v));

/** Rows as PostgREST returns them → Settings. Numeric columns can arrive as strings, so everything is coerced. */
export function fromRows(
  row: SettingsRow,
  years: LeaveYearRow[],
  extras: ExtraDayOffRow[],
  holidays: UserHolidayRow[],
): { settings: Settings; onboardedAt: string | null } {
  const d = DEFAULT_SETTINGS;
  const leaveYears: Record<string, LeaveYearEntry> = {};
  for (const y of years) {
    leaveYears[String(y.year)] = {
      ...(y.entitlement != null ? { entitlement: n(y.entitlement, 0) } : {}),
      ...(y.carried_in != null ? { carriedIn: n(y.carried_in, 0) } : {}),
      taken: n(y.taken, 0),
      ...(y.taken_as_of ? { asOf: y.taken_as_of } : {}),
      adjustment: n(y.adjustment, 0),
    };
  }
  const extraDaysOff: ExtraDayOff[] = extras
    .map((e): ExtraDayOff =>
      e.kind === "fixed"
        ? { id: e.id, name: e.name, kind: "fixed", date: e.date ?? "", portion: n(e.portion, 1) === 0.5 ? 0.5 : 1 }
        : { id: e.id, name: e.name, kind: "floating", year: n(e.year, 0), days: n(e.days, 1) },
    )
    .sort((a, b) => (a.kind === "fixed" ? a.date : `${a.year}-99`).localeCompare(b.kind === "fixed" ? b.date : `${b.year}-99`));

  return {
    onboardedAt: row.onboarded_at,
    settings: {
      homeAirport: row.home_airport ?? d.homeAirport,
      leave: {
        yearStartMonth: n(row.leave_year_start_month, d.leave.yearStartMonth),
        entitlement: n(row.annual_leave, d.leave.entitlement),
        carryCap: row.carry_cap == null ? null : n(row.carry_cap, 0),
        carryExpiry: row.carry_expiry ?? null,
        reserve: n(row.leave_reserve, d.leave.reserve),
      },
      leaveYears,
      allowlist: row.allowlist ?? d.allowlist,
      lambda: n(row.lambda, d.lambda),
      mu: n(row.mu, d.mu),
      rho: n(row.rho, d.rho),
      tau: n(row.tau, d.tau),
      departurePolicy: row.departure_day_policy ?? d.departurePolicy,
      returnPolicy: row.return_day_policy ?? d.returnPolicy,
      saturdayPolicy: row.saturday_ph_policy ?? d.saturdayPolicy,
      inLieu: row.in_lieu ?? {},
      extraDaysOff,
      userHolidays: holidays.map((h) => ({ date: h.date, name: h.name })).sort((a, b) => a.date.localeCompare(b.date)),
      diversityDays: n(row.diversity_days, d.diversityDays),
      shortlistK: n(row.shortlist_k, d.shortlistK),
      maxStops: n(row.max_stops, d.maxStops),
      theme: row.theme ?? d.theme,
    },
  };
}
