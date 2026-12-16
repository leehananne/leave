"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { buildTrips } from "@/lib/data/fixtures";
import type { TripDraft } from "@/lib/data/trip-draft";
import type { Trip } from "@/lib/data/types";
import { useSettings } from "@/lib/settings-store";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { fromRow, toRow, TRIP_COLUMNS, type TripRow } from "@/lib/supabase/trips-db";

/**
 * The person's trips. Signed in, they're rows in Supabase `trips` (RLS: own rows only); prices arrive later from the
 * fare job. In sample-data mode (no Supabase, e.g. preview deploys) the seed trips show, and trips added there live
 * in memory until the page reloads.
 */
export type TripsStatus = "loading" | "ready" | "error";
export type SaveResult = { ok: true; id: string } | { ok: false; error: string };

interface Ctx {
  trips: Trip[];
  status: TripsStatus;
  /** Sample-data mode: nothing is saved. */
  sample: boolean;
  save: (draft: TripDraft, id?: string) => Promise<SaveResult>;
  remove: (id: string) => Promise<boolean>;
  retry: () => void;
}

const TripsContext = createContext<Ctx>({
  trips: [],
  status: "ready",
  sample: true,
  save: async () => ({ ok: false, error: "Not ready" }),
  remove: async () => false,
  retry: () => {},
});

const SAVE_FAILED = "Couldn't save the trip. Check your connection and try again.";

/** A draft as a trip, for sample-data mode (no database). */
function sampleTrip(d: TripDraft, id: string, maxStops: number): Trip {
  return {
    id, name: d.name, countryCode: d.countryCode, localName: d.localName, airports: d.airports, activity: d.activity,
    lengths: d.lengths, earliest: d.earliest, latest: d.latest, months: d.months, cabin: "economy", maxStops,
    status: "watching", priced: [],
  };
}

export function TripsProvider({ children }: { children: ReactNode }) {
  const { auth } = useAuth();
  const { settings } = useSettings();
  const sample = auth.status === "off";
  const userId = auth.status === "in" ? auth.userId : null;
  // Seed trips are built once per load; their "updated 2 h ago" times are relative to then.
  const [seed] = useState(() => (sample ? buildTrips(new Date()) : []));
  const [trips, setTrips] = useState<Trip[]>(seed);
  const [status, setStatus] = useState<TripsStatus>(sample ? "ready" : "loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (auth.status === "off" || auth.status === "loading") return;
    if (auth.status === "out") {
      setTrips([]);
      setStatus("ready");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    supabaseBrowser()
      .from("trips").select(TRIP_COLUMNS).order("created_at").returns<TripRow[]>()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) return setStatus("error");
        setTrips((data ?? []).map(fromRow));
        setStatus("ready");
      });
    return () => {
      cancelled = true;
    };
  }, [auth.status, userId, attempt]);

  const save = useCallback(async (draft: TripDraft, id?: string): Promise<SaveResult> => {
    if (sample) {
      const tripId = id ?? `local-${Date.now().toString(36)}`;
      const next = sampleTrip(draft, tripId, settings.maxStops);
      setTrips((ts) => (id ? ts.map((t) => (t.id === id ? { ...t, ...next, priced: t.priced, screen: t.screen, fetchedAt: t.fetchedAt } : t)) : [...ts, next]));
      return { ok: true, id: tripId };
    }
    const sb = supabaseBrowser();
    const row = toRow(draft, { origin: settings.homeAirport, maxStops: settings.maxStops });
    // A change of destination or dates makes old prices meaningless, so an edit clears the refresh state too.
    const res = id
      ? await sb.from("trips").update({ ...row, fetched_at: null, refresh_error: null, no_fares_reason: null }).eq("id", id).select(TRIP_COLUMNS).single<TripRow>()
      : await sb.from("trips").insert(row).select(TRIP_COLUMNS).single<TripRow>();
    if (res.error || !res.data) return { ok: false, error: SAVE_FAILED };
    const saved = fromRow(res.data);
    setTrips((ts) => (id ? ts.map((t) => (t.id === id ? saved : t)) : [...ts, saved]));
    return { ok: true, id: saved.id };
  }, [sample, settings.homeAirport, settings.maxStops]);

  const remove = useCallback(async (id: string) => {
    if (!sample) {
      const { error } = await supabaseBrowser().from("trips").delete().eq("id", id);
      if (error) return false;
    }
    setTrips((ts) => ts.filter((t) => t.id !== id));
    return true;
  }, [sample]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  const value = useMemo(() => ({ trips, status, sample, save, remove, retry }), [trips, status, sample, save, remove, retry]);
  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>;
}

export const useTripStore = () => useContext(TripsContext);

/** One trip by id: undefined while loading, null when there's no such trip (or it isn't yours). */
export function useTrip(id: string): Trip | null | undefined {
  const { trips, status } = useTripStore();
  return useMemo(() => {
    const t = trips.find((x) => x.id === id);
    if (t) return t;
    return status === "ready" ? null : undefined;
  }, [trips, status, id]);
}
