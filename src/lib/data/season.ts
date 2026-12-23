import { eachDay, type ISODate, type Weather } from "@/lib/domain";
import { weatherFor } from "./climate";
import { bestSeason } from "./places";
import type { Trip } from "./types";

/**
 * Season fit S ∈ [0, 1] for one window, until per-day season scores exist (architecture.md §4, season_scores):
 * the share of the window's days that fall in the season's months. The season is the best-season table's months
 * when there's an entry for this activity and country, otherwise the months the person picked.
 * Used by the fare job (to choose which windows to price) and the app (to rank them), so both agree.
 */
export function seasonFit(trip: Pick<Trip, "activity" | "countryCode" | "months">, depart: ISODate, ret: ISODate): { season: number; seasonNote: string } {
  const best = bestSeason(trip.activity, trip.countryCode)?.months;
  const months = best ?? trip.months;
  if (!months?.length) return { season: 0.5, seasonNote: "" };
  const days = eachDay(depart, ret);
  const inSeason = days.filter((d) => months.includes(Number(d.slice(5, 7)))).length;
  const season = Math.round((inSeason / days.length) * 100) / 100;
  const seasonNote = best
    ? season >= 1 ? "In season" : season > 0 ? "Edge of season" : "Out of season"
    : season >= 1 ? "In your months" : "Partly in your months";
  return { season, seasonNote };
}

/** Everything about a window that doesn't depend on its fare: season fit, and what the weather is usually like. */
export function windowFacts(trip: Pick<Trip, "activity" | "countryCode" | "months" | "airports">, depart: ISODate, ret: ISODate): { season: number; seasonNote: string; weather?: Weather } {
  return { ...seasonFit(trip, depart, ret), weather: weatherFor(trip.airports, depart, ret) };
}
