import { SG_HOLIDAYS, hueFor, type Hue } from "@/lib/domain";
import { buildTrips, buildUpdates, PAST_TRIPS, INTAKE_CHAT, TRIP_CHAT } from "./fixtures";
import type { Activity, Trip } from "./types";

/**
 * Read-side data access. Today it serves seed fixtures; swap the bodies for Supabase queries
 * (architecture.md §4) without touching the screens.
 */
export function getTrips(now = new Date()): Trip[] {
  return buildTrips(now);
}

export function getTrip(id: string, now = new Date()): Trip | undefined {
  return buildTrips(now).find((t) => t.id === id);
}

export const getUpdates = buildUpdates;
export const getPastTrips = () => PAST_TRIPS;
export const getIntakeChat = () => INTAKE_CHAT;
export const getTripChat = (id: string) => TRIP_CHAT[id] ?? [];

export function tripHue(t: Pick<Trip, "hue" | "countryCode">): Hue {
  return t.hue ?? hueFor(t.countryCode);
}

/** Fixed activity → Lucide motif mapping (design-system README, Iconography). */
export const ACTIVITY_ICON: Record<Activity, string> = {
  foliage: "leaf",
  skiing: "mountain-snow",
  beach: "waves",
  food: "utensils",
  city: "building-2",
  hiking: "footprints",
};

export const ACTIVITY_LABEL: Record<Activity, string> = {
  foliage: "Foliage",
  skiing: "Skiing",
  beach: "Beach",
  food: "Food",
  city: "City",
  hiking: "Hiking",
};

export const ACTIVITY_HUE: Record<Activity, Hue> = {
  foliage: "olive",
  skiing: "sky",
  beach: "mustard",
  food: "tomato",
  city: "stone",
  hiking: "red",
};

/** Observed public holidays from today to the end of `year`. */
export function holidaysAhead(year: number, now = new Date(), holidays = SG_HOLIDAYS): number {
  const today = now.toISOString().slice(0, 10);
  return holidays.filter((h) => h.observed.startsWith(String(year)) && h.observed >= today).length;
}
