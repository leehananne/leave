import type { ISODate, Seats, Segment } from "@/lib/domain";

/**
 * One adapter interface for every fare source (architecture.md §3). Today: SerpApi (serpapi.ts) —
 * Google Flights Calendar to screen, Google Flights to price. Duffel is out (decisions.md, open question 5).
 * Implementations run server-side only (route handlers / Edge Functions); keys never reach the client.
 */
export interface Route {
  origin: string;
  /** Airport codes, or a city's ID (metros.ts). */
  destinations: string[];
}

export interface DatePrice {
  depart: ISODate;
  ret: ISODate;
  priceSgd: number;
  currency: string;
  priceNative: number;
}

export interface Itinerary {
  depart: ISODate;
  ret: ISODate;
  priceSgd: number;
  segments: Segment[];
  stops: number;
  durationMin: number;
  priceLevel?: "low" | "typical" | "high";
  departTime: string;
  deepLink?: string;
  /** SerpApi: fetches the return flights for this outbound (one more search). */
  departureToken?: string;
  /** SerpApi: fetches booking options (sellers, fare brand, bag prices) for a full round trip. */
  bookingToken?: string;
  /** Google's price history for this date pair (about 60 days), when the source gives one. */
  history?: { date: ISODate; price: number }[];
  raw?: unknown;
}

export interface Constraints {
  cabin: "economy" | "premium" | "business";
  maxStops: number;
  allowlist: string[];
  /** Everyone going; one adult when unset. Prices come back as the total for all of them. */
  seats?: Seats;
}

export interface FareSource {
  readonly id: "serpapi";
  /** Departure dates in `dateRange`; `tripLength` in days, counting the departure and return days (a Mon–Sun trip is 7). */
  screen(route: Route, dateRange: [ISODate, ISODate], tripLength: number[], constraints: Constraints): Promise<DatePrice[]>;
  price(route: Route, depart: ISODate, ret: ISODate, constraints: Constraints): Promise<Itinerary[]>;
  /** The same on any airline, for suggesting which ones to turn on. Never ranked. */
  anyAirline(route: Route, depart: ISODate, ret: ISODate, constraints: Constraints): Promise<Itinerary[]>;
}
