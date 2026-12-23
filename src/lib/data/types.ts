import type { AirlineIdea, ISODate, Hue, PricedWindow, Seats } from "@/lib/domain";

/** Activity tags used by the season model; each maps to a fixed Lucide motif. */
export type Activity = "foliage" | "skiing" | "beach" | "food" | "city" | "hiking";

export type TripStatus = "watching" | "booked" | "past";

export interface Booking {
  depart: ISODate;
  ret: ISODate;
  carrier: string;
  outTime: string;
  backTime: string;
  paid: number;
  destinationCode: string;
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
  activity: Activity;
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
  name: string;
  hue: Hue;
  activity: Activity;
  month: string;
  spent: number;
  daysOff: number;
  leave: number;
}

export type UpdateKind = "good-price" | "confirmed" | "new-leader" | "stale" | "holidays";

export interface Update {
  id: string;
  kind: UpdateKind;
  tripId?: string;
  title: string;
  body: string;
  /** Optional bold figure inside the body, shown in good-fg. */
  highlight?: string;
  at: string;
  unread: boolean;
}

export interface ChatMessage {
  role: "me" | "claude";
  text: string;
  quickReplies?: string[];
}
