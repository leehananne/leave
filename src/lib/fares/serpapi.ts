import { AIRLINES, flightCodes, itineraryAllowed, SOLO, type ISODate, type Segment } from "@/lib/domain";
import { mainAirport } from "@/lib/data/metros";
import type { Constraints, DatePrice, FareSource, Itinerary, Route } from "./source";

/**
 * SerpApi's Google Flights engines (architecture.md §3, D-005):
 *   google_flights_calendar  screen: a round-trip price for every departure date in a range, one trip length per search
 *   google_flights           price: itineraries for one date pair; segments, duration, price level
 * Docs: https://serpapi.com/google-flights-calendar-api · https://serpapi.com/google-flights-api
 *
 * Query builders and parsers are pure, so they're tested against SerpApi's documented response shape.
 * The key is read on the server only (SERPAPI_KEY) and sent as the api_key parameter, the only way SerpApi takes it.
 * Checked against live responses from the data spike (scripts/spike/serpapi.mjs, fixtures/serpapi/).
 */

/** SERPAPI_BASE_URL points the adapter at a stand-in server in end-to-end tests; unset in every real deploy. */
const base = () => process.env.SERPAPI_BASE_URL || "https://serpapi.com";
const COMMON = { currency: "SGD", hl: "en", gl: "sg" } as const;
const CABIN: Record<Constraints["cabin"], string> = { economy: "1", premium: "2", business: "3" };

/**
 * Who's flying. A search for a group comes back priced for the whole group: checked live on 23 Dec 2026, where two
 * adults and a child cost 2.6 to 4.2 times one adult on the same dates, so multiplying one adult's fare would be wrong.
 */
export function passengers({ seats = SOLO }: Pick<Constraints, "seats">): Record<string, string> {
  return {
    adults: String(seats.adults),
    ...(seats.children && { children: String(seats.children) }),
    ...(seats.infantsSeat && { infants_in_seat: String(seats.infantsSeat) }),
    ...(seats.infantsLap && { infants_on_lap: String(seats.infantsLap) }),
  };
}

/** Google Flights' `stops` filter: 1 nonstop, 2 one stop or fewer, 3 two or fewer, 0 any. */
export const stopsParam = (maxStops: number) => (maxStops <= 0 ? "1" : maxStops === 1 ? "2" : maxStops === 2 ? "3" : "0");

/** The person's airlines, as Google should filter by them. The operating-carrier check still runs on every segment afterwards. */
export const includeAirlines = (allowlist: string[]) => flightCodes(allowlist).join(",");
/** No list, no filter: Google takes an empty one as "nothing matches". */
const airlineFilter = ({ allowlist }: Constraints): Record<string, string> => (allowlist.length ? { include_airlines: includeAirlines(allowlist) } : {});

/**
 * One destination airport per calendar search: with two ("HND,NRT") the Calendar API returned no results in the spike,
 * while each airport alone priced every date. (The Flights API takes several.) A city's ID counts as one, and covers all
 * its airports: "/m/04jpl" (London) priced every date (23 Dec 2026).
 * `nights` is SerpApi's round_trip_days: return date minus departure date. A 7-day window (Mon–Sun) is 6 nights.
 */
export function calendarQuery(origin: string, destination: string, from: ISODate, to: ISODate, nights: number, c: Constraints): Record<string, string> {
  return {
    engine: "google_flights_calendar",
    ...COMMON,
    ...passengers(c),
    type: "1",
    departure_id: origin,
    arrival_id: destination,
    date_range_start: from,
    date_range_end: to,
    round_trip_days: String(nights),
    travel_class: CABIN[c.cabin],
    stops: stopsParam(c.maxStops),
    ...airlineFilter(c),
  };
}

export function flightsQuery(route: Route, depart: ISODate, ret: ISODate, c: Constraints): Record<string, string> {
  return {
    engine: "google_flights",
    ...COMMON,
    ...passengers(c),
    type: "1",
    departure_id: route.origin,
    arrival_id: route.destinations.join(","),
    outbound_date: depart,
    return_date: ret,
    travel_class: CABIN[c.cabin],
    stops: stopsParam(c.maxStops),
    ...airlineFilter(c),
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
  /** The operating airline when it isn't the one in the flight number, e.g. "Air Japan" on NH 802. */
  plane_and_crew_by?: string;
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
const BY_NAME = new Map([
  ...Object.entries(AIRLINES).map(([code, name]) => [norm(name), code] as const),
  // Where Google's name for an airline isn't the catalogue's.
  ...Object.entries({ allnippon: "NH", juneyao: "HO", xiamen: "MF", vietjet: "VJ", lot: "LO", ita: "AZ", tap: "TP", scandinavian: "SK", southafrican: "SA" }),
]);

/** "NH 962" → "NH". */
export const carrierOf = (flightNumber: string) => flightNumber.trim().split(/\s+/)[0].toUpperCase();

/**
 * Wholly owned subsidiaries that fly under their parent's flight numbers and brand: treated as the parent, so
 * allowlisting ANA covers ANA flights flown by Air Japan. Only applies when the flight number is the parent's.
 */
export const SUBSIDIARIES: Record<string, string> = {
  airjapan: "NH", anawings: "NH", jair: "JL", bacityflyer: "BA", baeuroflyer: "BA", euroflyer: "BA", klmcityhopper: "KL", hop: "AF", airfrancehop: "AF",
  lufthansacityline: "LH", lufthansacity: "LH", iberiaexpress: "IB", aircanadarouge: "AC",
};

/**
 * Who flies the plane (D-004). Seen in live responses (10 Dec 2026, SIN–Japan, 80 segments): a codeshare is listed
 * under the operating airline's own flight number, with the sellers in `ticket_also_sold_by`; when someone else flies
 * under that number, `plane_and_crew_by` names them. The docs' "Operated by …" line in `extensions` never appeared,
 * but is still read. A named operator we can't map comes back as "?Name", which no allowlist contains, so the
 * itinerary is excluded rather than let through on a guess.
 */
export function operatorOf(s: Pick<SerpSegment, "flight_number" | "extensions" | "plane_and_crew_by">): string {
  const marketing = carrierOf(s.flight_number);
  const line = s.extensions?.find((e) => /^operated by\s/i.test(e.trim()));
  const name = (s.plane_and_crew_by ?? line?.trim().replace(/^operated by\s+/i, "").replace(/\s+as\s+.*$/i, "") ?? "").trim();
  if (!name) return marketing;
  const key = norm(name);
  if (SUBSIDIARIES[key] === marketing) return marketing;
  return BY_NAME.get(key) ?? `?${name}`;
}

/* ---------- Parsers ---------- */

const PRICE_LEVELS = new Set(["low", "typical", "high"]);

/** "No results" is an empty answer (dates not on sale yet, or no flights), not a failure. */
const isNoResults = (error: string) => /hasn't returned any results|no results/i.test(error);

/**
 * How far ahead Google Flights shows fares. In the spike (10 Dec 2026) Feb 2027 priced and 19 Nov 2027 (344 days out)
 * returned nothing; airlines open sales roughly 330–360 days ahead, so screening stops at 330 days.
 */
export const SALE_HORIZON_DAYS = 330;

/** Departure dates one calendar search covers. 92 days priced every date in one search (16 Dec 2026, SIN–NRT Mar–May). */
export const CALENDAR_MAX_DAYS = 92;

export function parseCalendar(json: SerpCalendarResponse): DatePrice[] {
  if (json.error) {
    if (isNoResults(json.error)) return [];
    throw new SerpApiError(json.error);
  }
  return (json.prices ?? [])
    .filter((p) => typeof p.price === "number")
    .map((p) => ({ depart: p.outbound_date, ret: p.return_date, priceSgd: p.price!, currency: "SGD", priceNative: p.price! }));
}

/** Outbound itineraries for one date pair. The price is the round trip's; return segments need a second search. */
export function parseFlights(json: SerpFlightsResponse, depart: ISODate, ret: ISODate): Itinerary[] {
  if (json.error) {
    if (isNoResults(json.error)) return [];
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
        ...(s.duration && { minutes: s.duration }),
        ...(!(carrierOf(s.flight_number) in AIRLINES) && { airline: s.airline }),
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

const today = () => new Date().toISOString().slice(0, 10);
const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);
const addDaysISO = (d: ISODate, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * Searches left this month, from SerpApi's Account API (free: it doesn't count as a search).
 * https://serpapi.com/account-api
 */
export async function searchesLeft(key = process.env.SERPAPI_KEY, fetcher: Fetch = fetch): Promise<number> {
  if (!key) throw new SerpApiError("SERPAPI_KEY is not set");
  const res = await fetcher(`${base()}/account.json?${new URLSearchParams({ api_key: key })}`);
  const body = (await res.json()) as { total_searches_left?: number; error?: string };
  if (!res.ok || typeof body.total_searches_left !== "number") throw new SerpApiError(body.error ?? `SerpApi account HTTP ${res.status}`);
  return body.total_searches_left;
}

/** Server only. `searches` counts billable calls, for the budget (architecture.md §6). */
export function serpApiSource(key = process.env.SERPAPI_KEY, fetcher: Fetch = fetch): FareSource & { searches: number } {
  if (!key) throw new SerpApiError("SERPAPI_KEY is not set");
  const get = async <T>(params: Record<string, string>): Promise<T> => {
    const res = await fetcher(`${base()}/search.json?${new URLSearchParams({ ...params, api_key: key })}`);
    source.searches++;
    const body = (await res.json()) as T & { error?: string };
    if (!res.ok && !body.error) throw new SerpApiError(`SerpApi HTTP ${res.status}`);
    return body;
  };
  /**
   * The Calendar API's include_airlines is patchy: SIN–ICN with the allowlist returned no results for Mar–Apr 2027
   * while the same search without it priced all 61 days (16 Dec 2026; SIN–NRT with it worked in the spike). When a
   * filtered calendar is empty, ask once more unfiltered. Screening only chooses which windows to price; the
   * operating-carrier check on the Flights results still applies, so this can't let a disallowed airline through.
   */
  const calendar = async (q: Record<string, string>) => {
    const days = parseCalendar(await get(q));
    const airport = mainAirport(q.arrival_id);
    if (days.length || (!q.include_airlines && airport === q.arrival_id)) return days;
    // A city's second try is its main airport, in case Google doesn't take that city's ID.
    const { include_airlines: _, ...unfiltered } = q;
    return parseCalendar(await get({ ...unfiltered, arrival_id: airport }));
  };
  const source = {
    id: "serpapi" as const,
    searches: 0,
    /**
     * Departure dates [from, to], one search per destination (airport or city) per trip length (days, counting both travel
     * days); the cheapest airport wins each date pair.
     */
    async screen(route: Route, [from, to]: [ISODate, ISODate], tripLength: number[], c: Constraints) {
      const end = minDate(to, addDaysISO(today(), SALE_HORIZON_DAYS));
      if (from > end) return [];
      const best = new Map<string, DatePrice>();
      for (const dest of route.destinations)
        for (const days of [...new Set(tripLength)])
          for (const d of await calendar(calendarQuery(route.origin, dest, from, end, days - 1, c))) {
            const k = `${d.depart}/${d.ret}`;
            if (!best.has(k) || d.priceSgd < best.get(k)!.priceSgd) best.set(k, d);
          }
      return [...best.values()].sort((a, b) => a.depart.localeCompare(b.depart) || a.ret.localeCompare(b.ret));
    },
    async price(route: Route, depart: ISODate, ret: ISODate, c: Constraints) {
      const json = await get<SerpFlightsResponse>(flightsQuery(route, depart, ret, c));
      const history = priceHistory(json);
      return keepAllowed(parseFlights(json, depart, ret), c).map((i) => (history.length ? { ...i, history } : i));
    },
    async anyAirline(route: Route, depart: ISODate, ret: ISODate, c: Constraints) {
      const its = parseFlights(await get<SerpFlightsResponse>(flightsQuery(route, depart, ret, { ...c, allowlist: [] })), depart, ret);
      return its.filter((i) => i.stops <= c.maxStops);
    },
  };
  return source;
}
