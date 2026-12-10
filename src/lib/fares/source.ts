import type { ISODate, Segment } from "@/lib/domain";

/**
 * One adapter interface for every fare source (architecture.md §3). Today: SerpApi (serpapi.ts) —
 * Google Flights Calendar to screen, Google Flights to price. Duffel is out (decisions.md, open question 5).
 * Implementations run server-side only (route handlers / Edge Functions); keys never reach the client.
 */
export interface Route {
  origin: string;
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
  raw?: unknown;
}

export interface Constraints {
  cabin: "economy" | "premium" | "business";
  maxStops: number;
  allowlist: string[];
}

export interface FareSource {
  readonly id: "serpapi";
  screen(route: Route, dateRange: [ISODate, ISODate], tripLength: number[], constraints: Constraints): Promise<DatePrice[]>;
  price(route: Route, depart: ISODate, ret: ISODate, constraints: Constraints): Promise<Itinerary[]>;
}
