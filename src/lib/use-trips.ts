"use client";

import { useMemo } from "react";
import { ago, isStale, partyOf, rank, type RankedWindow } from "@/lib/domain";
import { useTripStore } from "@/lib/trips-store";
import type { Trip } from "@/lib/data/types";
import { usePeople } from "@/lib/people-store";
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
  const { others } = usePeople();
  const { trips: saved } = useTripStore();
  const now = useNow();
  const hourKey = Math.floor(now.getTime() / 3_600_000);
  return useMemo(() => {
    const trips = saved.map((trip) => {
      const { top } = rank(trip.priced, settings, partyOf(trip, others));
      const best = top[0];
      const hist = best?.history;
      return {
        trip,
        best,
        top,
        stale: trip.fetchedAt && isStale(trip.fetchedAt, now) ? ago(trip.fetchedAt, now).replace(" ago", " old") : undefined,
        change: hist && hist.length > 1 ? hist[hist.length - 1].price - hist[0].price : undefined,
      };
    });
    return { now, trips };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, others, saved, hourKey]);
}
