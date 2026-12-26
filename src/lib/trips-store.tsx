"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { buildTrips } from "@/lib/data/fixtures";
import { companionsOf, seatsFor, wants, type ISODate, type Person } from "@/lib/domain";
import type { TripDraft } from "@/lib/data/trip-draft";
import type { Booking, Trip } from "@/lib/data/types";
import { isWatched } from "@/lib/data/bookings";
import { usePeople } from "@/lib/people-store";
import { useSettings } from "@/lib/settings-store";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { FARE_COLUMNS, fromRow, searchKey, toRow, TRIP_COLUMNS, withFares, type FareRow, type TripRow } from "@/lib/supabase/trips-db";

/**
 * The person's trips. Signed in, they're rows in Supabase `trips` (RLS: own rows only) with prices from the fare
 * job's latest run (`trip_fares`). Saving a trip, or changing what it searches for, starts a run
 * (POST /api/trips/{id}/refresh); useFareRun follows it. In sample-data mode (no Supabase, e.g. preview deploys)
 * the seed trips show, and trips added there live in memory until the page reloads.
 */
export type TripsStatus = "loading" | "ready" | "error";
export type SaveResult = { ok: true; id: string } | { ok: false; error: string };

/** What asking for a refresh came back with. */
export type FareKick =
  | { state: "starting" }
  | { state: "started"; runId: string }
  | { state: "unavailable"; message: string }
  | { state: "failed"; message: string };

interface Ctx {
  trips: Trip[];
  status: TripsStatus;
  /** Sample-data mode: nothing is saved. */
  sample: boolean;
  save: (draft: TripDraft, id?: string) => Promise<SaveResult>;
  remove: (id: string) => Promise<boolean>;
  /** Whether this trip weighs the weather for whoever favours milder months. Re-ranks; prices stay. */
  setMildMonths: (id: string, on: boolean) => Promise<boolean>;
  /** Stops (or restarts) the price checks. */
  setPaused: (id: string, on: boolean) => Promise<boolean>;
  /** Moves a trip to Booked, or changes what was booked. */
  book: (id: string, booking: Booking) => Promise<boolean>;
  /** Back to watching. */
  unbook: (id: string) => Promise<boolean>;
  retry: () => void;
  /** The latest refresh asked for in this session, per trip. */
  kicks: Record<string, FareKick>;
  /** `fresh` runs even if this search ran minutes ago, for when the person's airlines have changed since. */
  checkPrices: (id: string, reason?: "saved" | "manual", fresh?: boolean) => Promise<FareKick>;
  /** Prices one set of dates on the person's airlines (one search), then shows it with the rest. */
  checkDates: (id: string, depart: ISODate, ret: ISODate) => Promise<{ found: boolean } | { error: string }>;
  /** Re-reads one trip and its prices, after a run finishes. */
  reload: (id: string) => Promise<void>;
}

const TripsContext = createContext<Ctx>({
  trips: [],
  status: "ready",
  sample: true,
  save: async () => ({ ok: false, error: "Not ready" }),
  remove: async () => false,
  setMildMonths: async () => false,
  setPaused: async () => false,
  book: async () => false,
  unbook: async () => false,
  retry: () => {},
  kicks: {},
  checkPrices: async () => ({ state: "unavailable", message: "Not ready" }),
  checkDates: async () => ({ error: "Not ready" }),
  reload: async () => {},
});

/** Trips with their latest prices. A failure to read prices leaves the trips without them rather than failing the list. */
async function loadFares(trips: Trip[]): Promise<Trip[]> {
  const ids = trips.filter((t) => t.fetchedAt).map((t) => t.id);
  if (!ids.length) return trips;
  const { data, error } = await supabaseBrowser().from("trip_fares").select(FARE_COLUMNS).in("trip_id", ids).returns<FareRow[]>();
  if (error) {
    console.warn("Couldn't load prices:", error.message);
    return trips;
  }
  return trips.map((t) => withFares(t, data.filter((r) => r.trip_id === t.id)));
}

const SAVE_FAILED = "Couldn't save the trip. Check your connection and try again.";

/** The form checks the party first, so this is only reached when someone was changed on another device. */
const saveError = (message: string) =>
  message.includes("trips_party_size") ? "One search covers up to 9 people. Leave someone out, or make a second trip."
  : message.includes("trips_lap_infants") ? "Each baby on a lap needs their own adult. Give one a seat, or bring another adult."
  : SAVE_FAILED;

/** A draft as a trip, for sample-data mode (no database). `before` is the trip being edited, if any. */
function sampleTrip(d: TripDraft, id: string, maxStops: number, before?: Trip): Trip {
  return {
    id, name: d.name, countryCode: d.countryCode, localName: d.localName, airports: d.airports, activity: d.activity, alsoFor: d.alsoFor,
    lengths: d.lengths, earliest: d.earliest, latest: d.latest, months: d.months,
    cabin: d.cabin ?? before?.cabin ?? "economy", maxStops: d.maxStops ?? maxStops, maxLeave: d.maxLeave ?? before?.maxLeave,
    people: d.people ?? before?.people, mildMonths: before?.mildMonths, status: before?.status ?? "watching", booking: before?.booking, priced: [],
  };
}

/** Prices go when what they were searched for changes. */
const keepPrices = (next: Trip, before: Trip): Trip =>
  searchKey(next) === searchKey(before) ? next : { ...next, priced: [], screen: undefined, fetchedAt: undefined, refreshError: undefined, noFaresReason: undefined, airlineIdeas: undefined, widenedStops: undefined };

/** What the database works out from a trip's people (migration 0007), for sample-data mode. */
function withParty(t: Trip, people: Person[]): Trip {
  if (!isWatched(t)) return t;
  const going = companionsOf(t, people);
  return keepPrices({ ...t, people: going.map((p) => p.id), seats: seatsFor(going), schoolHolidays: going.some((p) => wants(p, "schoolHolidays")) }, t);
}

export function TripsProvider({ children }: { children: ReactNode }) {
  const { auth } = useAuth();
  const { settings } = useSettings();
  const { others, version } = usePeople();
  const sample = auth.status === "off";
  const userId = auth.status === "in" ? auth.userId : null;
  // Seed trips are built once per load; their "updated 2 h ago" times are relative to then.
  const [seed] = useState(() => (sample ? buildTrips(new Date()) : []));
  const [stored, setTrips] = useState<Trip[]>(seed);
  const trips = useMemo(() => (sample ? stored.map((t) => withParty(t, others)) : stored), [sample, stored, others]);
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
      .then(async ({ data, error }) => {
        if (cancelled) return;
        if (error) return setStatus("error");
        const priced = await loadFares((data ?? []).map(fromRow));
        if (cancelled) return;
        setTrips(priced);
        setStatus("ready");
      });
    return () => {
      cancelled = true;
    };
  }, [auth.status, userId, attempt]);

  // Someone changed or was removed: the database has updated their trips, and cleared prices that no longer fit. Read
  // them again, but don't start fare checks: one edit could touch every trip, and each check spends searches.
  const seen = useRef(version);
  useEffect(() => {
    if (seen.current === version) return;
    seen.current = version;
    if (sample) return;
    supabaseBrowser().from("trips").select(TRIP_COLUMNS).order("created_at").returns<TripRow[]>()
      .then(async ({ data, error }) => {
        if (!error) setTrips(await loadFares(data.map(fromRow)));
      });
  }, [sample, version]);

  const [kicks, setKicks] = useState<Record<string, FareKick>>({});
  const checkPrices = useCallback(async (id: string, reason: "saved" | "manual" = "manual", fresh = false): Promise<FareKick> => {
    const set = (k: FareKick) => {
      setKicks((ks) => ({ ...ks, [id]: k }));
      return k;
    };
    if (sample) return set({ state: "unavailable", message: "Fare checks aren't connected on this deploy." });
    set({ state: "starting" });
    try {
      const res = await fetch(`/api/trips/${id}/refresh`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason, fresh }) });
      const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string; message?: string };
      if (res.ok && body.id) return set({ state: "started", runId: body.id });
      if (res.status === 503) return set({ state: "unavailable", message: body.message ?? "Fare checks aren't connected yet." });
      return set({ state: "failed", message: body.message ?? `Couldn't start the fare check (${body.error ?? res.status}).` });
    } catch {
      return set({ state: "failed", message: "Couldn't reach the server to start the fare check." });
    }
  }, [sample]);

  const reload = useCallback(async (id: string) => {
    if (sample) return;
    const { data, error } = await supabaseBrowser().from("trips").select(TRIP_COLUMNS).eq("id", id).maybeSingle<TripRow>();
    if (error) return;
    if (!data) return setTrips((ts) => ts.filter((t) => t.id !== id));
    const [fresh] = await loadFares([fromRow(data)]);
    setTrips((ts) => ts.map((t) => (t.id === id ? fresh : t)));
  }, [sample]);

  const checkDates = useCallback(async (id: string, depart: ISODate, ret: ISODate) => {
    if (sample) return { error: "Fare checks aren't connected on this deploy." };
    try {
      const res = await fetch(`/api/trips/${id}/check`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ depart, ret }) });
      const body = (await res.json().catch(() => ({}))) as { found?: boolean; message?: string };
      if (!res.ok || body.found === undefined) return { error: body.message ?? "Couldn't check that price. Try again in a minute." };
      if (body.found) await reload(id);
      return { found: body.found };
    } catch {
      return { error: "Couldn't reach the server. Check your connection and try again." };
    }
  }, [sample, reload]);

  const save = useCallback(async (draft: TripDraft, id?: string): Promise<SaveResult> => {
    const before = id ? trips.find((t) => t.id === id) : undefined;
    const maxStops = before?.maxStops ?? settings.maxStops;
    if (sample) {
      const tripId = id ?? `local-${Date.now().toString(36)}`;
      const next = sampleTrip(draft, tripId, maxStops, before);
      setTrips((ts) => (id
        ? ts.map((t) => (t.id === id ? keepPrices({ ...t, ...next, priced: t.priced }, t) : t))
        : [...ts, next]));
      return { ok: true, id: tripId };
    }
    const sb = supabaseBrowser();
    const row = toRow(draft, { origin: settings.homeAirport, maxStops });
    // Changing what a trip searches for clears its prices (a database trigger, migration 0006); a rename keeps them.
    const res = id
      ? await sb.from("trips").update(row).eq("id", id).select(TRIP_COLUMNS).single<TripRow>()
      : await sb.from("trips").insert(row).select(TRIP_COLUMNS).single<TripRow>();
    if (res.error || !res.data) return { ok: false, error: saveError(res.error?.message ?? "") };
    const row2 = fromRow(res.data);
    const same = before && searchKey(before) === searchKey(row2);
    const saved = same ? { ...row2, priced: before.priced, screen: before.screen } : row2;
    setTrips((ts) => (id ? ts.map((t) => (t.id === id ? saved : t)) : [...ts, saved]));
    if (isWatched(saved) && (!same || !saved.fetchedAt)) void checkPrices(saved.id, "saved");
    return { ok: true, id: saved.id };
  }, [sample, settings.homeAirport, settings.maxStops, trips, checkPrices]);

  const remove = useCallback(async (id: string) => {
    if (!sample) {
      const { error } = await supabaseBrowser().from("trips").delete().eq("id", id);
      if (error) return false;
    }
    setTrips((ts) => ts.filter((t) => t.id !== id));
    return true;
  }, [sample]);

  /**
   * Shows a change at once, saves it, and puts it back if that failed. With `saveFirst`, shows it only once it's saved:
   * for a change that replaces the page it was made on, which would take the form and its error message with it.
   */
  const change = useCallback(async (id: string, patch: Partial<Trip>, row: Record<string, unknown>, saveFirst = false) => {
    const before = trips.find((t) => t.id === id);
    if (!before) return false;
    const show = (p: Partial<Trip>) => setTrips((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
    if (sample) {
      // With the party worked out so far, which a booked trip keeps.
      show({ ...before, ...patch });
      return true;
    }
    if (!saveFirst) show(patch);
    const { error } = await supabaseBrowser().from("trips").update(row).eq("id", id);
    if (!error && saveFirst) show(patch);
    if (error && !saveFirst) show(Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof Trip]])));
    return !error;
  }, [sample, trips]);

  const setMildMonths = useCallback((id: string, on: boolean) => change(id, { mildMonths: on }, { mild_months: on }), [change]);
  const setPaused = useCallback((id: string, on: boolean) => {
    const status = on ? "paused" : "watching";
    return change(id, { status }, { status });
  }, [change]);
  const book = useCallback((id: string, booking: Booking) => change(id, { status: "booked", booking }, { status: "booked", booking }, true), [change]);
  const unbook = useCallback((id: string) => change(id, { status: "watching", booking: undefined }, { status: "watching", booking: null }, true), [change]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  const value = useMemo(
    () => ({ trips, status, sample, save, remove, setMildMonths, setPaused, book, unbook, retry, kicks, checkPrices, checkDates, reload }),
    [trips, status, sample, save, remove, setMildMonths, setPaused, book, unbook, retry, kicks, checkPrices, checkDates, reload],
  );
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
