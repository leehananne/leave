import type { Activity, Booking, Trip, TripStatus } from "@/lib/data/types";
import type { TripDraft } from "@/lib/data/trip-draft";
import { landingOf, windowFacts } from "@/lib/data/season";
import { bagsExtra, isSolo, type AirlineIdea, type Hue, type PriceLevel, type PricedWindow, type Segment } from "@/lib/domain";

/** A `trips` row (migrations 0001 + 0005 + 0007 + 0008 + 0009 + 0011) as PostgREST returns it. */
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
  also_for: string[];
  cabin: string;
  max_stops: number;
  max_leave: number | string | null;
  status: string;
  fetched_at: string | null;
  refresh_error: string | null;
  no_fares_reason: string | null;
  airline_ideas: AirlineIdea[] | null;
  widened_stops: number | null;
  people: string[];
  adults: number;
  children: number;
  infants_seat: number;
  infants_lap: number;
  school_holidays: boolean;
  mild_months: boolean;
  booking: Booking | null;
  created_at: string;
}

export const TRIP_COLUMNS =
  "id, name, country_code, local_name, hue, origin, destinations, length_days, earliest, latest, months, activity, also_for, cabin, max_stops, max_leave, status, fetched_at, refresh_error, no_fares_reason, airline_ideas, widened_stops, people, adults, children, infants_seat, infants_lap, school_holidays, mild_months, booking, created_at";

/**
 * What the form and the chat write. Owner comes from the session (column default auth.uid()), never from the client.
 * Seats and school holidays aren't written: the database works them out from `people` (trips_party, migration 0007).
 * Who's going, cabin and leave cap are left out unless the draft sets them, so editing a trip in the form keeps the ones it has.
 */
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
    also_for: d.alsoFor ?? [],
    max_stops: d.maxStops ?? s.maxStops,
    ...(d.cabin && { cabin: d.cabin }),
    ...(d.maxLeave != null && { max_leave: d.maxLeave }),
    ...(d.people && { people: d.people }),
  };
}

const STATUSES: TripStatus[] = ["watching", "paused", "booked", "past"];
const CABINS: Trip["cabin"][] = ["economy", "premium", "business"];

/** A saved trip as the screens read it. Prices come from the fare job (fare_snapshots), so none yet. */
export function fromRow(r: TripRow): Trip {
  return {
    id: r.id,
    name: r.name,
    countryCode: r.country_code.trim(),
    localName: r.local_name ?? undefined,
    origin: r.origin,
    airports: r.destinations,
    activity: r.activity as Activity,
    alsoFor: r.also_for.length ? (r.also_for as Activity[]) : undefined,
    hue: (r.hue as Hue | null) ?? undefined,
    lengths: [...r.length_days].sort((a, b) => a - b),
    earliest: r.earliest,
    latest: r.latest,
    months: r.months ?? undefined,
    cabin: CABINS.includes(r.cabin as Trip["cabin"]) ? (r.cabin as Trip["cabin"]) : "economy",
    maxStops: r.max_stops,
    maxLeave: r.max_leave == null ? undefined : Number(r.max_leave),
    people: r.people,
    seats: { adults: r.adults, children: r.children, infantsSeat: r.infants_seat, infantsLap: r.infants_lap },
    schoolHolidays: r.school_holidays,
    mildMonths: r.mild_months,
    status: STATUSES.includes(r.status as TripStatus) ? (r.status as TripStatus) : "watching",
    fetchedAt: r.fetched_at ?? undefined,
    refreshError: r.refresh_error ?? undefined,
    noFaresReason: r.no_fares_reason ?? undefined,
    airlineIdeas: r.airline_ideas ?? undefined,
    widenedStops: r.widened_stops ?? undefined,
    booking: r.booking ?? undefined,
    priced: [],
  };
}

/** The fields a fare refresh searches with. Prices only change (and are only re-fetched) when this does. */
export function searchKey(t: Pick<Trip, "origin" | "airports" | "lengths" | "earliest" | "latest" | "months" | "maxStops" | "cabin" | "seats" | "schoolHolidays">): string {
  return JSON.stringify([t.origin ?? "", [...t.airports], [...t.lengths].sort((a, b) => a - b), t.earliest, t.latest, t.months ?? null, t.maxStops, t.cabin,
    // Only when there's something to say, so a trip for one keeps the key it had before travellers.
    ...(isSolo(t.seats) && !t.schoolHolidays ? [] : [t.seats, Boolean(t.schoolHolidays)])]);
}

/** A row of the `trip_fares` view (migrations 0006 + 0008): one snapshot from the trip's latest refresh. */
export interface FareRow {
  trip_id: string;
  stage: "screen" | "detail" | "confirm";
  depart: string;
  ret: string;
  fetched_at: string;
  price_sgd: number | string;
  marketing_carriers: string[];
  operating_carriers: string[];
  stops: number | null;
  via: string[] | null;
  duration_min: number | null;
  price_level: string | null;
  depart_time: string | null;
  price_history: { date: string; price: number }[] | null;
  segments: Segment[] | null;
}

export const FARE_COLUMNS =
  "trip_id, stage, depart, ret, fetched_at, price_sgd, marketing_carriers, operating_carriers, stops, via, duration_min, price_level, depart_time, price_history, segments";

const LEVELS: PriceLevel[] = ["low", "typical", "high"];

/**
 * A trip with its latest prices: the priced windows the app ranks (detail snapshots) and the cheapest screened price
 * per departure date for the calendar's heat strip. Season fit and weather are worked out here, as the job does (season.ts).
 */
export function withFares(trip: Trip, rows: FareRow[]): Trip {
  const screen: Record<string, number> = {};
  const priced: PricedWindow[] = [];
  for (const r of rows) {
    const price = Number(r.price_sgd);
    if (r.stage === "screen") {
      if (screen[r.depart] == null || price < screen[r.depart]) screen[r.depart] = price;
      continue;
    }
    const carrier = r.marketing_carriers[0] ?? "";
    const operator = r.operating_carriers[0];
    priced.push({
      depart: r.depart,
      ret: r.ret,
      price,
      confidence: r.stage === "confirm" ? "confirmed" : "detailed",
      fetchedAt: r.fetched_at,
      departTime: r.depart_time?.slice(0, 5) ?? undefined,
      carrier,
      operatingCarrier: operator && operator !== carrier ? operator : undefined,
      stops: r.stops ?? 0,
      via: r.via?.length ? r.via.join(", ") : undefined,
      flightMinutes: r.duration_min ?? 0,
      segments: r.segments ?? undefined,
      bagsExtra: (r.segments && bagsExtra(r.segments)) || undefined,
      priceLevel: LEVELS.includes(r.price_level as PriceLevel) ? (r.price_level as PriceLevel) : undefined,
      history: r.price_history ?? undefined,
      ...windowFacts(trip, r.depart, r.ret, landingOf(r.segments ?? undefined)),
    });
  }
  priced.sort((a, b) => a.depart.localeCompare(b.depart) || a.ret.localeCompare(b.ret));
  return { ...trip, priced, screen: Object.keys(screen).length ? screen : undefined };
}
