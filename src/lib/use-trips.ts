"use client";

import { useMemo } from "react";
import { ago, isStale, rank, toDate, type RankedWindow } from "@/lib/domain";
import { getTrips } from "@/lib/data/repo";
import type { Trip } from "@/lib/data/types";
import { useSettings } from "@/lib/settings-store";
import { useNow } from "@/lib/use-now";

export interface TripSummary {
  trip: Trip;
  best?: RankedWindow;
  top: RankedWindow[];
  /** "3 d old" when prices are past the refresh window. */
  stale?: string;
  /** 30-day price change of the best window. */
  change?: number;
}

/** Every trip with its current best window, ranked with the live settings. */
export function useTrips(): { now: Date; trips: TripSummary[] } {
  const { settings } = useSettings();
  const now = useNow();
  const hourKey = Math.floor(now.getTime() / 3_600_000);
  return useMemo(() => {
    const trips = getTrips(now).map((trip) => {
      const { top } = rank(trip.priced, settings);
      const best = top[0];
      const hist = best?.history;
      return {
        trip,
        best,
        top,
        stale: isStale(trip.fetchedAt, now) ? ago(trip.fetchedAt, now).replace(" ago", " old") : undefined,
        change: hist && hist.length > 1 ? hist[hist.length - 1].price - hist[0].price : undefined,
      };
    });
    return { now, trips };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, hourKey]);
}

/** Leave picture for a year: allowance, leave the watched best windows would use, holidays ahead. */
export function leaveYear(trips: TripSummary[], settings: { annualLeave: number }) {
  const watching = trips.filter((t) => t.trip.status === "watching" && t.best);
  const year = watching.length
    ? Math.min(...watching.map((t) => toDate(t.best!.depart).getUTCFullYear()))
    : new Date().getFullYear() + 1;
  const inYear = watching.filter((t) => toDate(t.best!.depart).getUTCFullYear() === year);
  const planned = inYear.reduce((s, t) => s + t.best!.leave.leaveDays, 0);
  return { year, planned, tripsPlanned: inYear.length, left: Math.max(0, settings.annualLeave - planned) };
}
