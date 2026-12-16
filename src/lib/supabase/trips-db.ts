import type { Activity, Trip, TripStatus } from "@/lib/data/types";
import type { TripDraft } from "@/lib/data/trip-draft";
import type { Hue } from "@/lib/domain";

/** A `trips` row (migrations 0001 + 0005) as PostgREST returns it. */
export interface TripRow {
  id: string;
  name: string;
  country_code: string;
  local_name: string | null;
  hue: string | null;
  origin: string;
  destinations: string[];
  length_days: number[];
  earliest: string;
  latest: string;
  months: number[] | null;
  activity: string;
  cabin: string;
  max_stops: number;
  max_leave: number | string | null;
  status: string;
  fetched_at: string | null;
  refresh_error: string | null;
  no_fares_reason: string | null;
  created_at: string;
}

export const TRIP_COLUMNS =
  "id, name, country_code, local_name, hue, origin, destinations, length_days, earliest, latest, months, activity, cabin, max_stops, max_leave, status, fetched_at, refresh_error, no_fares_reason, created_at";

/** What the form writes. Owner comes from the session (column default auth.uid()), never from the client. */
export function toRow(d: TripDraft, s: { origin: string; maxStops: number }) {
  return {
    name: d.name,
    country_code: d.countryCode,
    local_name: d.localName ?? null,
    origin: s.origin,
    destinations: d.airports,
    length_days: d.lengths,
    earliest: d.earliest,
    latest: d.latest,
    months: d.months,
    activity: d.activity,
    max_stops: s.maxStops,
  };
}

const STATUSES: TripStatus[] = ["watching", "booked", "past"];
const CABINS: Trip["cabin"][] = ["economy", "premium", "business"];

/** A saved trip as the screens read it. Prices come from the fare job (fare_snapshots), so none yet. */
export function fromRow(r: TripRow): Trip {
  return {
    id: r.id,
    name: r.name,
    countryCode: r.country_code.trim(),
    localName: r.local_name ?? undefined,
    airports: r.destinations,
    activity: r.activity as Activity,
    hue: (r.hue as Hue | null) ?? undefined,
    lengths: [...r.length_days].sort((a, b) => a - b),
    earliest: r.earliest,
    latest: r.latest,
    months: r.months ?? undefined,
    cabin: CABINS.includes(r.cabin as Trip["cabin"]) ? (r.cabin as Trip["cabin"]) : "economy",
    maxStops: r.max_stops,
    maxLeave: r.max_leave == null ? undefined : Number(r.max_leave),
    // "paused" isn't shown yet; it reads as watching.
    status: STATUSES.includes(r.status as TripStatus) ? (r.status as TripStatus) : "watching",
    fetchedAt: r.fetched_at ?? undefined,
    refreshError: r.refresh_error ?? undefined,
    noFaresReason: r.no_fares_reason ?? undefined,
    priced: [],
  };
}
