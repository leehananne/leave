import { AIRLINES, EXCLUDED, itineraryAllowed, type ISODate, type Segment } from "@/lib/domain";
import type { Constraints, DatePrice, FareSource, Itinerary, Route } from "./source";

/**
 * SerpApi's Google Flights engines (architecture.md §3, D-005):
 *   google_flights_calendar  screen: a round-trip price for every departure date in a range, one trip length per search
 *   google_flights           price: itineraries for one date pair; segments, duration, price level
 * Docs: https://serpapi.com/google-flights-calendar-api · https://serpapi.com/google-flights-api
 *
 * Query builders and parsers are pure, so they're tested against SerpApi's documented response shape.
 * The key is read on the server only (SERPAPI_KEY) and sent as the api_key parameter, the only way SerpApi takes it.
 * Not yet checked against live responses: that's the data spike (scripts/spike/serpapi.mjs).
 */

const ENDPOINT = "https://serpapi.com/search.json";
const COMMON = { currency: "SGD", hl: "en", gl: "sg", adults: "1" } as const;
const CABIN: Record<Constraints["cabin"], string> = { economy: "1", premium: "2", business: "3" };

/** Google Flights' `stops` filter: 1 nonstop, 2 one stop or fewer, 3 two or fewer, 0 any. */
export const stopsParam = (maxStops: number) => (maxStops <= 0 ? "1" : maxStops === 1 ? "2" : maxStops === 2 ? "3" : "0");

/** Allowlisted airlines Google may return. The operating-carrier check still runs on every segment afterwards. */
export const includeAirlines = (allowlist: string[]) => allowlist.filter((c) => !EXCLUDED.has(c)).join(",");

export function calendarQuery(route: Route, from: ISODate, to: ISODate, tripDays: number, c: Constraints): Record<string, string> {
  return {
    engine: "google_flights_calendar",
    ...COMMON,
    type: "1",
    departure_id: route.origin,
    arrival_id: route.destinations.join(","),
    date_range_start: from,
    date_range_end: to,
    round_trip_days: String(tripDays),
    travel_class: CABIN[c.cabin],
    stops: stopsParam(c.maxStops),
    include_airlines: includeAirlines(c.allowlist),
  };
}

export function flightsQuery(route: Route, depart: ISODate, ret: ISODate, c: Constraints): Record<string, string> {
  return {
    engine: "google_flights",
    ...COMMON,
    type: "1",
    departure_id: route.origin,
    arrival_id: route.destinations.join(","),
    outbound_date: depart,
    return_date: ret,
    travel_class: CABIN[c.cabin],
    stops: stopsParam(c.maxStops),
    include_airlines: includeAirlines(c.allowlist),
  };
}

/* ---------- Response shapes (only the fields we read) ---------- */

interface SerpSegment {
  departure_airport: { id: string; time: string };
  arrival_airport: { id: string; time: string };
  duration?: number;
  airline: string;
  flight_number: string;
  extensions?: string[];
  ticket_also_sold_by?: string[];
}
interface SerpItinerary {
  flights: SerpSegment[];
  layovers?: { id: string; duration: number }[];
  total_duration: number;
  price?: number;
  departure_token?: string;
  booking_token?: string;
}
interface SerpFlightsResponse {
  error?: string;
  best_flights?: SerpItinerary[];
  other_flights?: SerpItinerary[];
  price_insights?: { lowest_price?: number; price_level?: string; typical_price_range?: number[]; price_history?: number[][] };
}
interface SerpCalendarResponse {
  error?: string;
  prices?: { outbound_date: string; return_date: string; price?: number; low_price?: boolean }[];
}

export class SerpApiError extends Error {}

/* ---------- Carriers ---------- */

const norm = (name: string) =>
  name.toLowerCase().replace(/\b(airlines?|airways|air lines|international)\b/g, "").replace(/[^a-z0-9]/g, "");
const BY_NAME = new Map(Object.entries(AIRLINES).map(([code, name]) => [norm(name), code]));

/** "NH 962" → "NH". */
export const carrierOf = (flightNumber: string) => flightNumber.trim().split(/\s+/)[0].toUpperCase();

/**
 * Who flies the plane. Google lists a codeshare under the operating airline's own flight and puts the sellers in
 * `ticket_also_sold_by`; when a partner or subsidiary operates under the seller's number, an "Operated by …" line
 * appears in `extensions`. A named operator we can't map to a code comes back as "?Name", which no allowlist contains,
 * so the itinerary is excluded rather than let through on a guess (D-004).
 */
export function operatorOf(s: Pick<SerpSegment, "flight_number" | "extensions">): string {
  const line = s.extensions?.find((e) => /^operated by\s/i.test(e.trim()));
  if (!line) return carrierOf(s.flight_number);
  const name = line.trim().replace(/^operated by\s+/i, "").replace(/\s+as\s+.*$/i, "").trim();
  return BY_NAME.get(norm(name)) ?? `?${name}`;
}

/* ---------- Parsers ---------- */

const PRICE_LEVELS = new Set(["low", "typical", "high"]);

export function parseCalendar(json: SerpCalendarResponse): DatePrice[] {
  if (json.error) throw new SerpApiError(json.error);
  return (json.prices ?? [])
    .filter((p) => typeof p.price === "number")
    .map((p) => ({ depart: p.outbound_date, ret: p.return_date, priceSgd: p.price!, currency: "SGD", priceNative: p.price! }));
}

/** Outbound itineraries for one date pair. The price is the round trip's; return segments need a second search. */
export function parseFlights(json: SerpFlightsResponse, depart: ISODate, ret: ISODate): Itinerary[] {
  if (json.error) {
    // "Google Flights hasn't returned any results" is an empty answer, not a failure.
    if (/hasn't returned any results|no results/i.test(json.error)) return [];
    throw new SerpApiError(json.error);
  }
  const level = json.price_insights?.price_level;
  const priceLevel = level && PRICE_LEVELS.has(level) ? (level as Itinerary["priceLevel"]) : undefined;
  return [...(json.best_flights ?? []), ...(json.other_flights ?? [])]
    .filter((f) => typeof f.price === "number" && f.flights?.length > 0)
    .map((f) => {
      const segments: Segment[] = f.flights.map((s) => ({
        from: s.departure_airport.id,
        to: s.arrival_airport.id,
        marketing: carrierOf(s.flight_number),
        operating: operatorOf(s),
        departs: s.departure_airport.time.replace(" ", "T"),
        arrives: s.arrival_airport.time.replace(" ", "T"),
      }));
      return {
        depart,
        ret,
        priceSgd: f.price!,
        segments,
        stops: f.layovers?.length ?? f.flights.length - 1,
        durationMin: f.total_duration,
        priceLevel,
        departTime: segments[0].departs.slice(11, 16),
        departureToken: f.departure_token,
        bookingToken: f.booking_token,
      };
    });
}

/** Google's price history for the search (timestamps in seconds), as dated points. */
export function priceHistory(json: SerpFlightsResponse): { date: ISODate; price: number }[] {
  return (json.price_insights?.price_history ?? []).map(([t, price]) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), price }));
}

/** Itineraries within the constraints: every outbound segment operated by an allowlisted airline, stops within the cap. */
export function keepAllowed(its: Itinerary[], c: Constraints): Itinerary[] {
  return its.filter((i) => i.stops <= c.maxStops && itineraryAllowed(i.segments, c.allowlist));
}

/* ---------- The adapter ---------- */

type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Server only. `searches` counts billable calls, for the budget (architecture.md §6). */
export function serpApiSource(key = process.env.SERPAPI_KEY, fetcher: Fetch = fetch): FareSource & { searches: number } {
  if (!key) throw new SerpApiError("SERPAPI_KEY is not set");
  const get = async <T>(params: Record<string, string>): Promise<T> => {
    const res = await fetcher(`${ENDPOINT}?${new URLSearchParams({ ...params, api_key: key })}`);
    source.searches++;
    const body = (await res.json()) as T & { error?: string };
    if (!res.ok && !body.error) throw new SerpApiError(`SerpApi HTTP ${res.status}`);
    return body;
  };
  const source = {
    id: "serpapi" as const,
    searches: 0,
    async screen(route: Route, [from, to]: [ISODate, ISODate], tripLength: number[], c: Constraints) {
      const out: DatePrice[] = [];
      for (const days of [...new Set(tripLength)]) out.push(...parseCalendar(await get(calendarQuery(route, from, to, days, c))));
      return out;
    },
    async price(route: Route, depart: ISODate, ret: ISODate, c: Constraints) {
      return keepAllowed(parseFlights(await get(flightsQuery(route, depart, ret, c)), depart, ret), c);
    },
  };
  return source;
}
