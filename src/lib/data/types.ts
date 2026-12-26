import type { AirlineIdea, ISODate, Hue, PricedWindow, Seats } from "@/lib/domain";

/** Activity tags used by the season model; each maps to a fixed Lucide motif. */
export type Activity = "foliage" | "skiing" | "beach" | "food" | "city" | "hiking";

/** "paused" keeps the trip and its prices but stops the daily checks. A booked trip counts as past once it's over (bookings.ts). */
export type TripStatus = "watching" | "paused" | "booked" | "past";

/** What the person booked, as they told us. Only the dates and the airport are always known. */
export interface Booking {
  depart: ISODate;
  ret: ISODate;
  destinationCode: string;
  carrier?: string;
  /** Local departure time out, "HH:MM". An evening one can save a leave day (D-009). */
  outTime?: string;
  backTime?: string;
  /** For everyone going. */
  paid?: number;
}

/** Mirrors the `trips` table (architecture.md §4) plus what the UI reads alongside it. */
export interface Trip {
  id: string;
  name: string;
  countryCode: string;
  localName?: string;
  /** Departure airport; the person's home airport when the trip was saved. */
  origin?: string;
  airports: string[];
  /** The main goal: the one its stamp shows. */
  activity: Activity;
  /** The other goals, at most two (D-030). */
  alsoFor?: Activity[];
  /** Per-trip stamp hue override; otherwise derived from the country code. */
  hue?: Hue;
  lengths: number[];
  /** First departure date searched. */
  earliest: ISODate;
  /** Last return date. */
  latest: ISODate;
  /** Departure months (1–12); undefined means every day from earliest. */
  months?: number[];
  cabin: "economy" | "premium" | "business";
  maxStops: number;
  maxLeave?: number;
  /** Who else is going: ids of saved people. Unset or empty: just the person. */
  people?: string[];
  /** Airline seats for everyone going; unset means one adult. Worked out from `people` by the database. */
  seats?: Seats;
  /** Someone going only travels in the school holidays, so only those dates are searched. */
  schoolHolidays?: boolean;
  /** False: ignore the weather on this trip, even for people who favour milder months. */
  mildMonths?: boolean;
  status: TripStatus;
  /** Last successful fare refresh; undefined until prices first come in. */
  fetchedAt?: string;
  /** Set when the latest refresh failed; the UI keeps showing the last good prices. */
  refreshError?: string;
  /** Detailed (or indicative) prices for the shortlisted windows — the ranking input. */
  priced: PricedWindow[];
  /** Cheapest screened (calendar) price per departure date — drives the heat-strip. */
  screen?: Record<ISODate, number>;
  /** Why no window could be priced, e.g. none of the person's airlines fly the route. */
  noFaresReason?: string;
  /** With no prices: airlines that do fly there, to turn on (D-021). */
  airlineIdeas?: AirlineIdea[];
  /** The stops these prices have, when nothing fitted the trip's own limit (D-021). */
  widenedStops?: number;
  booking?: Booking;
}

export interface PastTrip {
  /** Unset for the sample ones, which have no page. */
  id?: string;
  name: string;
  hue: Hue;
  activity: Activity;
  year: number;
  month: string;
  /** Unset when the person didn't say what they paid. */
  spent?: number;
  daysOff: number;
  leave: number;
}

export type UpdateKind = "price-drop" | "new-leader" | "first-prices" | "failed";

/** Something a fare check found (lib/updates.ts). */
export interface Update {
  /** How much cheaper the trip's No.1 got, on a price-drop about it. */
  cheaper?: number;
  id: string;
  kind: UpdateKind;
  tripId: string;
  title: string;
  body: string;
  at: string;
  /** The window it's about has a good price now. */
  good?: boolean;
}

export interface ChatMessage {
  role: "me" | "claude";
  text: string;
  quickReplies?: string[];
}
