import type { ISODate, Hue, PricedWindow } from "@/lib/domain";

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
  status: TripStatus;
  /** Last successful fare refresh; undefined until prices first come in. */
  fetchedAt?: string;
  /** Set when the latest refresh failed; the UI keeps showing the last good prices. */
  refreshError?: string;
  /** Detailed (or indicative) prices for the shortlisted windows — the ranking input. */
  priced: PricedWindow[];
  /** Cheapest screened (calendar) price per departure date — drives the heat-strip. */
  screen?: Record<ISODate, number>;
  /** Why no window could be priced, e.g. no allowlisted airline flies the route. */
  noFaresReason?: string;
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
