import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanAllowlist, DEFAULT_SETTINGS, type ExtraDayOff, type LeaveYearEntry, type Settings, type SpecialRule, type UserHoliday } from "@/lib/domain";

/**
 * Settings ↔ the `settings`, `leave_years`, `extra_days_off` and `user_holidays` tables
 * (supabase/migrations 0001–0004 + 0010). Mapping plus the read (fetchSettings); the save_settings() call lives in settings-store.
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
  /** Special leave only (migration 0010). */
  rule: SpecialRule | null;
  use_from: string | null;
  use_to: string | null;
  yearly: boolean | null;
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
    extra_days_off: s.extraDaysOff.map((e): ExtraDayOffRow => {
      const row = { id: e.id, name: e.name, kind: e.kind, date: null, portion: null, year: null, days: null, rule: null, use_from: null, use_to: null, yearly: null };
      if (e.kind === "fixed") return { ...row, date: e.date, portion: e.portion };
      if (e.kind === "floating") return { ...row, year: e.year, days: e.days };
      return { ...row, date: e.date, days: e.days, rule: e.rule, use_from: e.from ?? null, use_to: e.to ?? null, yearly: e.yearly };
    }),
    user_holidays: s.userHolidays.map((h) => ({ date: h.date, name: h.name })),
  };
}

const n = (v: unknown, fallback: number) => (v == null || v === "" || Number.isNaN(Number(v)) ? fallback : Number(v));

const sortKey = (e: ExtraDayOff) => (e.kind === "floating" ? `${e.year}-99` : e.date);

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
    .map((e): ExtraDayOff => {
      if (e.kind === "fixed") return { id: e.id, name: e.name, kind: "fixed", date: e.date ?? "", portion: n(e.portion, 1) === 0.5 ? 0.5 : 1 };
      if (e.kind === "floating") return { id: e.id, name: e.name, kind: "floating", year: n(e.year, 0), days: n(e.days, 1) };
      return {
        id: e.id, name: e.name, kind: "special", date: e.date ?? "", days: n(e.days, 1), rule: e.rule ?? "day",
        ...(e.use_from && e.use_to && { from: e.use_from, to: e.use_to }), yearly: e.yearly ?? false,
      };
    })
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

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
      allowlist: cleanAllowlist(row.allowlist ?? d.allowlist),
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

/**
 * Reads one person's settings. In the browser row-level security limits the rows to the signed-in person; the fare
 * job reads with the secret key, which bypasses it, so it passes `owner`. Null when they haven't saved settings yet.
 */
export async function fetchSettings(sb: SupabaseClient, owner?: string): Promise<{ settings: Settings; onboardedAt: string | null } | null> {
  const rows = (table: string, columns: string) => {
    const q = sb.from(table).select(columns);
    return owner ? q.eq("owner", owner) : q;
  };
  const [s, y, e, h] = await Promise.all([
    rows("settings", "*").maybeSingle<SettingsRow>(),
    rows("leave_years", "year, entitlement, carried_in, taken, taken_as_of, adjustment").returns<LeaveYearRow[]>(),
    rows("extra_days_off", "id, name, kind, date, portion, year, days, rule, use_from, use_to, yearly").returns<ExtraDayOffRow[]>(),
    rows("user_holidays", "date, name").returns<UserHolidayRow[]>(),
  ]);
  const error = s.error ?? y.error ?? e.error ?? h.error;
  if (error) throw error;
  if (!s.data) return null;
  return fromRows(s.data, y.data ?? [], e.data ?? [], h.data ?? []);
}
