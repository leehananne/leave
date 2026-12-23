"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { isWatched } from "@/lib/data/bookings";
import { getUpdates } from "@/lib/data/repo";
import type { Update } from "@/lib/data/types";
import { usePeople } from "@/lib/people-store";
import { useSettings } from "@/lib/settings-store";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { FARE_COLUMNS } from "@/lib/supabase/trips-db";
import { useTripStore } from "@/lib/trips-store";
import { isUnread, updatesFor, type FareCheck, type HistoryRow } from "@/lib/updates";

/** How far back the page goes. */
const DAYS = 45;

interface Ctx {
  updates: Update[];
  status: "loading" | "ready" | "error";
  /** When the person last opened Updates; null if never. */
  seenAt: string | null;
  unread: number;
  /** Everything so far has been seen. */
  markSeen: () => void;
  retry: () => void;
}

const UpdatesContext = createContext<Ctx>({ updates: [], status: "ready", seenAt: null, unread: 0, markSeen: () => {}, retry: () => {} });

/** Updates are worked out here from saved fare checks, not stored; only when they were last seen is. */
export function UpdatesProvider({ children }: { children: ReactNode }) {
  const { auth } = useAuth();
  const { trips, status: tripsStatus, sample } = useTripStore();
  const { settings } = useSettings();
  const { others } = usePeople();
  const userId = auth.status === "in" ? auth.userId : null;
  const [seed] = useState(() => (sample ? getUpdates(new Date()) : []));
  const [history, setHistory] = useState<{ checks: FareCheck[]; fares: HistoryRow[] }>({ checks: [], fares: [] });
  const [seenAt, setSeenAt] = useState<string | null>(() => (sample ? new Date(Date.now() - 86_400_000).toISOString() : null));
  const [status, setStatus] = useState<Ctx["status"]>(sample ? "ready" : "loading");
  const [attempt, setAttempt] = useState(0);

  // Read again when a check finishes, which changes one of these.
  const watched = useMemo(() => trips.filter(isWatched), [trips]);
  const version = watched.map((t) => `${t.id}:${t.fetchedAt ?? ""}:${t.refreshError ?? ""}`).join("|");

  useEffect(() => {
    if (sample || !userId || tripsStatus !== "ready") return;
    let cancelled = false;
    const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
    const sb = supabaseBrowser();
    Promise.all([
      sb.from("fare_refreshes").select("id, trip_id, status, search_key, finished_at, error")
        .in("status", ["done", "failed"]).gt("finished_at", since).order("finished_at", { ascending: false }).returns<FareCheck[]>(),
      sb.from("fare_history").select(`refresh_id, ${FARE_COLUMNS}`).gt("finished_at", since).order("finished_at", { ascending: false }).returns<HistoryRow[]>(),
      sb.from("settings").select("updates_seen_at").maybeSingle<{ updates_seen_at: string | null }>(),
    ]).then(([checks, fares, seen]) => {
      if (cancelled) return;
      if (checks.error || fares.error || seen.error) return setStatus("error");
      setHistory({ checks: checks.data, fares: fares.data });
      setSeenAt((s) => (s && (!seen.data?.updates_seen_at || s > seen.data.updates_seen_at) ? s : seen.data?.updates_seen_at ?? null));
      setStatus("ready");
    }, () => !cancelled && setStatus("error"));
    return () => {
      cancelled = true;
    };
  }, [sample, userId, tripsStatus, version, attempt]);

  const updates = useMemo(
    () => (sample ? seed.filter((u) => watched.some((t) => t.id === u.tripId)) : updatesFor(watched, history.checks, history.fares, settings, others, new Date())),
    [sample, seed, watched, history, settings, others],
  );
  const unread = updates.filter((u) => isUnread(u, seenAt)).length;

  const markSeen = useCallback(() => {
    const at = new Date().toISOString();
    setSeenAt(at);
    // Not worth an error if it fails: the marks come back next time.
    if (userId) void supabaseBrowser().from("settings").update({ updates_seen_at: at }).eq("owner", userId).then();
  }, [userId]);
  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((a) => a + 1);
  }, []);

  const value = useMemo(() => ({ updates, status, seenAt, unread, markSeen, retry }), [updates, status, seenAt, unread, markSeen, retry]);
  return <UpdatesContext.Provider value={value}>{children}</UpdatesContext.Provider>;
}

export const useUpdates = () => useContext(UpdatesContext);
