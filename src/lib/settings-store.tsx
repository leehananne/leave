"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cleanAllowlist, DEFAULT_SETTINGS, leaveFor, partyOf, rank, type Settings, type Ranking } from "@/lib/domain";
import { SAMPLE_AIRLINES } from "@/lib/data/fixtures";
import type { Trip } from "@/lib/data/types";
import { useAuth } from "@/lib/auth";
import { usePeople } from "@/lib/people-store";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { fetchSettings, toPayload } from "@/lib/supabase/settings-db";

/**
 * The person's settings. Signed in, they live in Supabase (settings, leave_years, extra_days_off, user_holidays)
 * and localStorage keeps a copy for the theme on first paint. With Supabase not configured (sample-data mode),
 * localStorage is the only store. Ranking reads from here, so a change re-ranks every trip instantly (R9).
 */
const KEY = "leave.settings.v1";
const SAVE_DELAY_MS = 500;

export type SettingsStatus = "loading" | "ready" | "error";

interface Ctx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  /** The same, but resolves once it's saved (false if that failed), for when a fare check has to see the change. */
  saveNow: (patch: Partial<Settings>) => Promise<boolean>;
  /** "loading" while a signed-in person's settings are fetched; "error" if that failed. */
  status: SettingsStatus;
  /** Finished first-run setup. Always true in sample-data mode. */
  onboarded: boolean;
  finishOnboarding: () => void;
  /** The last save to the database failed; the change is still on screen. */
  saveFailed: boolean;
  /** Reload after a failed load, or save again after a failed save. */
  retry: () => void;
}

const SettingsContext = createContext<Ctx>({
  settings: DEFAULT_SETTINGS,
  update: () => {},
  saveNow: async () => true,
  status: "ready",
  onboarded: true,
  finishOnboarding: () => {},
  saveFailed: false,
  retry: () => {},
});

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
  return { ...DEFAULT_SETTINGS, ...rest, saturdayPolicy, leave, leaveYears: rest.leaveYears ?? {}, allowlist: cleanAllowlist(rest.allowlist ?? DEFAULT_SETTINGS.allowlist) };
}

function readLocal(): Settings | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch {
    return null; // private mode or blocked storage
  }
}

function writeLocal(s: Settings | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Sample mode has no onboarding, so it starts with some airlines on. */
const SAMPLE_SETTINGS: Settings = { ...DEFAULT_SETTINGS, allowlist: SAMPLE_AIRLINES };

const loadFromDb = () => fetchSettings(supabaseBrowser());

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { auth } = useAuth();
  const [settings, setSettings] = useState<Settings>(auth.status === "off" ? SAMPLE_SETTINGS : DEFAULT_SETTINGS);
  const [status, setStatus] = useState<SettingsStatus>(auth.status === "off" ? "ready" : "loading");
  const [onboardedAt, setOnboardedAt] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const userId = auth.status === "in" ? auth.userId : null;
  // What the next save sends, and whether saving is allowed (only once this person's settings have loaded).
  const latest = useRef({ settings, onboardedAt, canSave: false });
  const saver = useRef<{ timer?: ReturnType<typeof setTimeout>; running?: Promise<boolean>; next?: Promise<boolean> }>({});

  /** Saves the latest settings; true when they're in. One save at a time: a change made during one goes in the next. */
  const flush = useCallback((): Promise<boolean> => {
    const sv = saver.current;
    clearTimeout(sv.timer);
    sv.timer = undefined;
    if (!latest.current.canSave) return Promise.resolve(false);
    if (sv.running) {
      return (sv.next ??= sv.running.then(() => {
        sv.next = undefined;
        return flush();
      }));
    }
    sv.running = (async () => {
      try {
        const { error } = await supabaseBrowser().rpc("save_settings", { payload: toPayload(latest.current.settings, latest.current.onboardedAt) });
        setSaveFailed(Boolean(error));
        return !error;
      } catch {
        setSaveFailed(true);
        return false;
      } finally {
        sv.running = undefined;
      }
    })();
    return sv.running;
  }, []);

  const scheduleSave = useCallback(() => {
    if (!latest.current.canSave) return;
    clearTimeout(saver.current.timer);
    saver.current.timer = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [flush]);

  // Load whenever who is signed in changes.
  useEffect(() => {
    let cancelled = false;
    latest.current.canSave = false;
    if (auth.status === "off") {
      const local = readLocal();
      if (local) setSettings(local);
      latest.current.settings = local ?? SAMPLE_SETTINGS;
      setStatus("ready");
      return;
    }
    if (auth.status === "loading") return;
    if (auth.status === "out") {
      // Signed out: forget the previous person's settings on this device.
      writeLocal(null);
      setSettings(DEFAULT_SETTINGS);
      setOnboardedAt(null);
      setStatus("ready");
      return;
    }
    setStatus("loading");
    loadFromDb().then(
      (saved) => {
        if (cancelled) return;
        // No row yet: first sign-in. Onboarding fills it in, and the first change saves it.
        const next = saved?.settings ?? DEFAULT_SETTINGS;
        latest.current = { settings: next, onboardedAt: saved?.onboardedAt ?? null, canSave: true };
        setSettings(next);
        setOnboardedAt(saved?.onboardedAt ?? null);
        writeLocal(next);
        setStatus("ready");
      },
      () => !cancelled && setStatus("error"),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status, userId, attempt]);

  // Don't lose a change made just before the tab is hidden or closed.
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && saver.current.timer && void flush();
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [flush]);

  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== "auto") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => applyTheme("auto");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [settings.theme]);

  const update = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        latest.current.settings = next;
        writeLocal(next);
        return next;
      });
      scheduleSave();
    },
    [scheduleSave],
  );

  const saveNow = useCallback(
    (patch: Partial<Settings>) => {
      const next = { ...latest.current.settings, ...patch };
      latest.current.settings = next;
      setSettings(next);
      writeLocal(next);
      return auth.status === "off" ? Promise.resolve(true) : flush();
    },
    [auth.status, flush],
  );

  const finishOnboarding = useCallback(() => {
    const at = latest.current.onboardedAt ?? new Date().toISOString();
    latest.current.onboardedAt = at;
    setOnboardedAt(at);
    void flush();
  }, [flush]);

  const retry = useCallback(() => {
    if (status === "error") setAttempt((a) => a + 1);
    else void flush();
  }, [status, flush]);

  const onboarded = auth.status === "off" || onboardedAt !== null;
  const value = useMemo(
    () => ({ settings, update, saveNow, status, onboarded, finishOnboarding, saveFailed, retry }),
    [settings, update, saveNow, status, onboarded, finishOnboarding, saveFailed, retry],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);

/** Rank a trip's priced windows with the current settings (and an optional per-trip leave cap). */
export function useRanking(trip: Trip | undefined, overrides?: Partial<Settings>): Ranking {
  const { settings } = useSettings();
  const { others } = usePeople();
  return useMemo(() => {
    if (!trip) return { top: [], all: [], survivors: [] };
    const s = { ...settings, ...overrides };
    const cap = trip.maxLeave;
    const pool = cap == null ? trip.priced : trip.priced.filter((w) => leaveFor(w, s).leaveDays <= cap);
    return rank(pool, s, partyOf(trip, others));
  }, [trip, settings, overrides, others]);
}

/** Inline script for <head>: sets data-theme before first paint so there is no light flash in dark mode. */
export const THEME_BOOT = `(function(){try{var s=JSON.parse(localStorage.getItem('${KEY}')||'{}');var t=s.theme||'auto';var d=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;
