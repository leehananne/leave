import { SG_HOLIDAYS, hueFor, type Hue } from "@/lib/domain";
import { buildTrips, buildUpdates, PAST_TRIPS, INTAKE_CHAT, INTAKE_TRIP } from "./fixtures";
import { goalsOf } from "./goals";
import type { Activity, Trip } from "./types";

/**
 * Sample data. Saved trips come from the trips store (lib/trips-store.tsx); these seed fixtures back sample-data mode,
 * the Settings ranking preview, and that mode's Updates and past trips.
 */
export function getSampleTrip(id: string, now = new Date()): Trip | undefined {
  return buildTrips(now).find((t) => t.id === id);
}

export const getUpdates = buildUpdates;
export const getPastTrips = () => PAST_TRIPS;
export const getIntakeChat = () => INTAKE_CHAT;
export const getIntakeTrip = () => INTAKE_TRIP;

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

/** "Foliage and food". */
export function goalsLabel(t: Pick<Trip, "activity" | "alsoFor">): string {
  const [first, ...rest] = goalsOf(t).map((g) => ACTIVITY_LABEL[g]);
  const others = rest.map((l) => l.toLowerCase());
  return [first, ...others.slice(0, -1)].join(", ") + (others.length ? ` and ${others[others.length - 1]}` : "");
}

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
