import type { ISODate, Segment } from "@/lib/domain";

/**
 * One adapter interface for every fare source (architecture.md §3):
 * SerpApi Google Flights Calendar (screen), SerpApi Google Flights (price), Duffel (confirm, P1).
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
  raw?: unknown;
}

export interface Constraints {
  cabin: "economy" | "premium" | "business";
  maxStops: number;
  allowlist: string[];
}

export interface FareSource {
  readonly id: "serpapi-calendar" | "serpapi-flights" | "duffel";
  screen(route: Route, dateRange: [ISODate, ISODate], tripLength: number[]): Promise<DatePrice[]>;
  price(route: Route, depart: ISODate, ret: ISODate, constraints: Constraints): Promise<Itinerary[]>;
}
