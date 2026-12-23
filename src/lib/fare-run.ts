"use client";

import { useEffect, useState } from "react";
import type { Trip } from "@/lib/data/types";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { useTripStore } from "@/lib/trips-store";

export type FareRunStage = "screening" | "pricing" | "ranking" | "done";

/** A fare refresh as the finding screen shows it. */
export interface FareRun {
  phase: "idle" | "starting" | "running" | "done" | "failed" | "unavailable";
  stage?: FareRunStage;
  windows?: number;
  screened?: number;
  priced?: number;
  message?: string;
}

interface RunRow {
  id: string;
  status: "running" | "done" | "failed" | "superseded";
  stage: FareRunStage;
  windows: number | null;
  screened: number | null;
  priced: number | null;
  error: string | null;
}

const RUN_COLUMNS = "id, status, stage, windows, screened, priced, error";
const POLL_MS = 2000;

/**
 * Follows a trip's fare refresh: the one this session started (kicks), else the trip's latest run if it's still
 * going. Polls `fare_refreshes` (RLS: own trips) every 2 s until the run ends, then reloads the trip's prices.
 */
export function useFareRun(trip: Trip): FareRun {
  const { sample, kicks, reload } = useTripStore();
  const kick = kicks[trip.id];
  const runId = kick?.state === "started" ? kick.runId : undefined;
  const [row, setRow] = useState<RunRow | null>(null);

  useEffect(() => {
    if (sample || (kick && kick.state !== "started")) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sb = supabaseBrowser();
    let sawRunning = false;
    const poll = async () => {
      const q = sb.from("fare_refreshes").select(RUN_COLUMNS);
      const { data, error } = runId
        ? await q.eq("id", runId).maybeSingle<RunRow>()
        : await q.eq("trip_id", trip.id).order("started_at", { ascending: false }).limit(1).maybeSingle<RunRow>();
      if (cancelled) return;
      if (error) {
        timer = setTimeout(poll, POLL_MS * 2);
        return;
      }
      if (data?.status === "running") {
        sawRunning = true;
        timer = setTimeout(poll, POLL_MS);
      } else if (data && (runId || sawRunning)) {
        // Before the run shows as done, or its old result would flash up.
        await reload(trip.id);
        if (cancelled) return;
      }
      setRow(data);
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sample, kick, runId, trip.id, reload]);

  if (sample) return trip.fetchedAt && !kick ? { phase: "idle" } : { phase: "unavailable", message: "Fare checks aren't connected on this deploy." };
  if (kick?.state === "starting") return { phase: "starting", stage: "screening" };
  if (kick?.state === "unavailable") return { phase: "unavailable", message: kick.message };
  if (kick?.state === "failed") return { phase: "failed", message: kick.message };
  // Started, but the first poll hasn't come back (or we're looking at an older run): show it starting.
  if (runId && row?.id !== runId) return { phase: "starting", stage: "screening" };
  if (!row) return { phase: "idle" };
  const counts = { windows: row.windows ?? undefined, screened: row.screened ?? undefined, priced: row.priced ?? undefined };
  if (row.status === "running") return { phase: "running", stage: row.stage, ...counts };
  if (row.status === "failed") return { phase: "failed", message: row.error ?? "The fare check failed.", ...counts };
  // A superseded run was for the trip before an edit; the edit started a new one, which the kick follows.
  return { phase: row.status === "done" ? "done" : "idle", stage: "done", ...counts };
}
