"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_SETTINGS, leaveFor, rank, type Settings, type Ranking } from "@/lib/domain";
import type { Trip } from "@/lib/data/types";

/**
 * Single-user settings, kept in localStorage until Supabase auth + the `settings` table land.
 * Ranking reads from here, so a change re-ranks every trip instantly without refetching (R9).
 */
const KEY = "leave.settings.v1";

interface Ctx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}

const SettingsContext = createContext<Ctx>({ settings: DEFAULT_SETTINGS, update: () => {} });

export function applyTheme(theme: Settings["theme"]) {
  const dark = theme === "dark" || (theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

/** Fills fields added since the settings were saved. v1 stored a single `annualLeave` number. */
function migrate(saved: Omit<Partial<Settings>, "saturdayPolicy"> & { annualLeave?: number; saturdayPolicy?: string; inLieuDates?: string[] }): Settings {
  // v1: annualLeave → leave.entitlement; saturdayPolicy none/in_lieu → pay/company (D-006, revised).
  const { annualLeave, inLieuDates: _old, saturdayPolicy: sat, ...rest } = saved;
  const saturdayPolicy: Settings["saturdayPolicy"] =
    sat === "company" || sat === "choose" || sat === "pay" ? sat : sat === "in_lieu" ? "company" : DEFAULT_SETTINGS.saturdayPolicy;
  const leave = { ...DEFAULT_SETTINGS.leave, ...(annualLeave != null ? { entitlement: annualLeave } : {}), ...rest.leave };
  return { ...DEFAULT_SETTINGS, ...rest, saturdayPolicy, leave, leaveYears: rest.leaveYears ?? {} };
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setSettings(migrate(JSON.parse(raw)));
    } catch {
      /* private mode or blocked storage: defaults are fine */
    }
  }, []);

  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== "auto") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => applyTheme("auto");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [settings.theme]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ settings, update }), [settings, update]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);

/** Rank a trip's priced windows with the current settings (and an optional per-trip leave cap). */
export function useRanking(trip: Trip | undefined, overrides?: Partial<Settings>): Ranking {
  const { settings } = useSettings();
  return useMemo(() => {
    if (!trip) return { top: [], all: [], survivors: [] };
    const s = { ...settings, ...overrides };
    const cap = trip.maxLeave;
    const pool = cap == null ? trip.priced : trip.priced.filter((w) => leaveFor(w, s).leaveDays <= cap);
    return rank(pool, s);
  }, [trip, settings, overrides]);
}

/** Inline script for <head>: sets data-theme before first paint so there is no light flash in dark mode. */
export const THEME_BOOT = `(function(){try{var s=JSON.parse(localStorage.getItem('${KEY}')||'{}');var t=s.theme||'auto';var d=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;
