import {
  addDays, bagsExtra, costOf, diffDays, itineraryAllowed, leaveFor, rank, SOLO_PARTY, sumCost, windowsFor, windowsOverlap,
  type AirlineIdea, type DateWindow, type ISODate, type Party, type PricedWindow, type Ranking, type Settings, type WindowSearch,
} from "@/lib/domain";
import { searchPoints, type SearchPoint } from "@/lib/data/metros";
import { landingOf, windowFacts } from "@/lib/data/season";
import type { Trip } from "@/lib/data/types";
import { airlineIdeas } from "./airline-ideas";
import { CALENDAR_MAX_DAYS, SALE_HORIZON_DAYS } from "./serpapi";
import type { Constraints, FareSource, Itinerary, Route } from "./source";

/**
 * The fare refresh for one trip (ranking-algorithm.md §2, D-017). Pure orchestration over a FareSource, so it runs
 * the same against SerpApi, recorded responses or a fake; the route handlers add the database around it.
 *
 *   1. Screen  calendar search per destination (a whole city, or an airport) and date range, one trip length: the cheapest round trip
 *              for every departure date (indicative).
 *   2. Choose  rank every window on its departure date's screened price; take the top 3, spread apart.
 *   3. Price   one Flights search per chosen window (all airports at once). Of the itineraries operated by
 *              allowlisted airlines, keep the one with the lowest ranking cost (fare, leave at its departure time,
 *              stops, hours), not just the lowest fare. A window with none is replaced, up to PRICE_MAX searches.
 *              When none of the first three has any, the trip is hard to reach (D-021): the best window is tried again
 *              with up to WIDEST stops, and if that finds nothing, once on any airline, to suggest which to turn on.
 *   4. Rank    the priced windows, as the app does with the person's settings.
 */

/** Windows priced per refresh: the top 3 the app shows (docs/spike-serpapi.md, search budget). */
export const PRICE_TOP = 3;
/** Flights searches per refresh at most, so windows with no allowlisted itinerary can be replaced. */
export const PRICE_MAX = 5;
/** Airports in one Flights search; a trip with more sends the city IDs instead. Google's own form takes 7. */
const MAX_CODES = 7;
/** The most stops searched, for a trip that can't be reached with fewer. */
export const WIDEST = 2;
/** Flights searches when widening: the first three, then either all three again or one again and one on any airline. */
const WIDEN_MAX = PRICE_TOP * 2;

export interface RefreshPlan {
  /** Windows in the trip's months (and school holidays, when that matters) with both flights on sale (windowsOnSale). */
  windows: DateWindow[];
  /** The one trip length screened: the middle of the trip's lengths. Flights then prices the exact lengths. */
  screenLength: number;
  /** Departure date ranges, each one calendar search per point. */
  ranges: [ISODate, ISODate][];
  points: SearchPoint[];
  /** The most searches this refresh can use (calendar retries included); the allowance check uses it. */
  maxSearches: number;
  /** True when the only windows left end beyond the sale horizon. */
  notOnSaleYet: boolean;
}

/** The trip's windows that can be searched today: leaving from tomorrow, and back within SALE_HORIZON_DAYS. */
export function windowsOnSale(trip: WindowSearch, today: ISODate): DateWindow[] {
  const first = addDays(today, 1), horizon = addDays(today, SALE_HORIZON_DAYS);
  return windowsFor(trip).filter((w) => w.depart >= first && w.ret <= horizon);
}

export function planRefresh(trip: Pick<Trip, "earliest" | "latest" | "lengths" | "months" | "airports" | "maxStops" | "schoolHolidays">, today: ISODate): RefreshPlan {
  const horizon = addDays(today, SALE_HORIZON_DAYS);
  const points = searchPoints(trip.airports);
  const windows = windowsOnSale(trip, today);
  const lengths = [...new Set(trip.lengths)].sort((a, b) => a - b);
  // Greedy: one range per CALENDAR_MAX_DAYS of departures. A gap between months costs nothing if it fits in one range.
  const ranges: [ISODate, ISODate][] = [];
  for (const d of [...new Set(windows.map((w) => w.depart))].sort()) {
    const last = ranges[ranges.length - 1];
    if (last && diffDays(last[0], d) < CALENDAR_MAX_DAYS) last[1] = d;
    else ranges.push([d, d]);
  }
  return {
    windows,
    screenLength: lengths[Math.floor((lengths.length - 1) / 2)] ?? 7,
    ranges,
    points,
    // ×2: an empty filtered calendar is asked again unfiltered (serpapi.ts).
    maxSearches: points.length * ranges.length * 2 + (ranges.length ? (trip.maxStops < WIDEST ? WIDEN_MAX : PRICE_MAX) : 0),
    notOnSaleYet: windows.length === 0 && windowsFor(trip).some((w) => w.ret > horizon),
  };
}

/** The cheapest screened round trip for one departure date. */
export interface ScreenedDate {
  depart: ISODate;
  ret: ISODate;
  price: number;
  /** Where to: an airport, or a city's airports ("HND/NRT"). */
  airport: string;
}

export interface PricedDetail {
  window: PricedWindow;
  itinerary: Itinerary;
}

export interface RefreshOutcome {
  plan: RefreshPlan;
  screened: ScreenedDate[];
  priced: PricedDetail[];
  ranking: Ranking;
  /** Why nothing could be priced; shown on the trip instead of results. */
  noFaresReason?: string;
  /** With no fares: airlines that do fly there. */
  airlineIdeas?: AirlineIdea[];
  /** The stops these journeys have, when the trip allows fewer but nothing has fewer. */
  widenedStops?: number;
}

export interface RefreshHooks {
  /** Called as the run moves on, for the progress screen. */
  onStage?: (stage: "pricing" | "ranking", counts: { windows: number; screened: number; priced?: number }) => Promise<void> | void;
  now?: () => string;
  /** Who's going, for ranking; just the person when unset. */
  party?: Party;
}

type RefreshTrip = Pick<Trip, "earliest" | "latest" | "lengths" | "months" | "airports" | "activity" | "alsoFor" | "countryCode" | "cabin" | "maxStops" | "maxLeave" | "seats" | "schoolHolidays"> & { origin?: string };

export async function runRefresh(trip: RefreshTrip, settings: Settings, source: FareSource, today: ISODate, hooks: RefreshHooks = {}): Promise<RefreshOutcome> {
  const now = hooks.now ?? (() => new Date().toISOString());
  const party = hooks.party ?? SOLO_PARTY;
  const plan = planRefresh(trip, today);
  const origin = trip.origin ?? settings.homeAirport;
  const c: Constraints = { cabin: trip.cabin, maxStops: trip.maxStops, allowlist: settings.allowlist, seats: trip.seats };
  const where = `${origin}–${plan.points.map((p) => p.label).join("/")}`;
  const empty = (noFaresReason: string, screened: ScreenedDate[] = [], ideas: AirlineIdea[] = []): RefreshOutcome =>
    ({ plan, screened, priced: [], ranking: rank([], settings, party), noFaresReason, ...(ideas.length && { airlineIdeas: ideas }) });

  if (!settings.allowlist.length) return empty("Pick the airlines you fly first. I only show flights on those.");

  if (!plan.windows.length)
    return empty(plan.notOnSaleYet
      ? "Not on sale yet. Airlines open fares about 11 months ahead; prices come in once they do."
      : trip.schoolHolidays
        ? "No school holidays left in these dates. Edit the trip to search later dates or shorter trips."
        : "No departures left in these dates. Edit the trip to search later dates.");

  // 1. Screen: every point × range at once. One failed search fails the run; the last good prices stay up.
  const lists = await Promise.all(
    plan.points.flatMap((point) =>
      plan.ranges.map((range) =>
        source.screen({ origin, destinations: [point.id] }, range, [plan.screenLength], c)
          .then((days) => days.map((d) => ({ depart: d.depart, ret: d.ret, price: d.priceSgd, airport: point.airports.join("/") })))),
    ),
  );
  const byDepart = new Map<ISODate, ScreenedDate>();
  for (const d of lists.flat()) {
    const had = byDepart.get(d.depart);
    if (!had || d.price < had.price) byDepart.set(d.depart, d);
  }
  const screened = [...byDepart.values()].sort((a, b) => a.depart.localeCompare(b.depart));

  // 2. Choose: each window takes its departure date's screened price (the screened length stands in for the others).
  // With no screened price at all, leave and season choose, and the fallback below looks further.
  const at = now();
  const prelim: PricedWindow[] = [];
  for (const w of plan.windows) {
    const s = byDepart.get(w.depart);
    if (!s && screened.length) continue;
    const pw: PricedWindow = {
      depart: w.depart, ret: w.ret, price: s?.price ?? 0, confidence: "indicative", fetchedAt: at,
      carrier: "", stops: 0, flightMinutes: 0, ...windowFacts(trip, w.depart, w.ret, s?.airport.split("/")),
    };
    if (trip.maxLeave != null && leaveFor(pw, settings).leaveDays > trip.maxLeave) continue;
    prelim.push(pw);
  }
  if (!prelim.length)
    return empty(`All these dates need more than ${trip.maxLeave} leave days. Raise the limit or pick other dates.`, screened);
  await hooks.onStage?.("pricing", { windows: plan.windows.length, screened: screened.length });

  // 3. Price: the top 3, spread apart; replace any without an allowlisted itinerary while searches remain.
  const order = rank(prelim, settings, party);
  const seen = new Set<string>();
  const candidates = [...order.top, ...order.survivors, ...order.all].filter((w) => {
    if (seen.has(w.key)) return false;
    seen.add(w.key);
    return true;
  });
  const route: Route = { origin, destinations: trip.airports.length <= MAX_CODES ? trip.airports : plan.points.map((p) => p.id) };
  // Season and weather are those of the airport an itinerary lands at, as in the app (trips-db.ts).
  const landing: Landing = (w, it) => ({ ...w, ...windowFacts(trip, w.depart, w.ret, landingOf(it.segments)) });
  const priced: PricedDetail[] = [];
  const price = async (batch: PricedWindow[], within: Constraints) => {
    const results = await Promise.all(batch.map((w) => source.price(route, w.depart, w.ret, within)));
    results.forEach((its, i) => {
      const best = bestItinerary(batch[i], its, settings, at, party, landing);
      if (best) priced.push({ window: toPriced(landing(batch[i], best), best, at), itinerary: best });
    });
  };
  const tried = new Set<string>();
  let first: PricedWindow[] = [];
  let budget = PRICE_MAX;
  // No screened price means Google has nothing within the stops: go straight to the fallback.
  while (screened.length && priced.length < PRICE_TOP && budget > 0) {
    const batch = spread(candidates.filter((w) => !tried.has(w.key)), priced.map((p) => p.window), Math.min(PRICE_TOP - priced.length, budget), settings.diversityDays);
    if (!batch.length) break;
    batch.forEach((w) => tried.add(w.key));
    budget -= batch.length;
    if (!first.length) first = batch;
    await price(batch, c);
    if (!priced.length) break;
  }

  // Hard to reach: more stops on the person's airlines, or else which airlines would do it.
  let widenedStops: number | undefined;
  if (!priced.length) {
    const [best, ...rest] = first.length ? first : spread(candidates, [], PRICE_TOP, settings.diversityDays);
    const wide = { ...c, maxStops: Math.max(c.maxStops, WIDEST) };
    if (c.maxStops < WIDEST || !screened.length) {
      await price([best], wide);
      if (priced.length) {
        await price(rest, wide);
        const stops = Math.max(...priced.map((p) => p.window.stops));
        if (stops > c.maxStops) widenedStops = stops;
      }
    }
    if (!priced.length) {
      const any = await source.anyAirline(route, best.depart, best.ret, wide);
      // The airline filter can miss flights it should find (serpapi.ts), so look for the person's own here too.
      const own = bestItinerary(best, any.filter((i) => itineraryAllowed(i.segments, settings.allowlist)), settings, at, party, landing);
      if (own) {
        priced.push({ window: toPriced(landing(best, own), own, at), itinerary: own });
        if (own.stops > c.maxStops) widenedStops = own.stops;
      }
      const { ideas, unlisted } = airlineIdeas(any, settings.allowlist);
      if (!own) return empty(
        ideas.length || unlisted.length
          ? `None of your airlines fly ${where} in these dates, even with ${wide.maxStops} stops.${ideas.length ? "" : ` The ones that do aren't in my list: ${unlisted.join(", ")}.`}`
          : `Google Flights shows no fares for ${where} in these dates.`,
        screened, ideas);
    }
  }
  await hooks.onStage?.("ranking", { windows: plan.windows.length, screened: screened.length, priced: priced.length });

  // 4. Rank, as the app does.
  return { plan, screened, priced, ranking: rank(priced.map((p) => p.window), settings, party), ...(widenedStops && { widenedStops }) };
}

/**
 * Prices one set of dates the person asked about (D-035): one Flights search, on their airlines and within the trip's stops
 * (or the stops it was widened to). Undefined when none of their airlines fly it.
 */
export async function priceOne(trip: RefreshTrip & Pick<Trip, "widenedStops">, w: DateWindow, settings: Settings, source: Pick<FareSource, "price">, party: Party = SOLO_PARTY, at = new Date().toISOString()): Promise<PricedDetail | undefined> {
  const points = searchPoints(trip.airports);
  const route: Route = { origin: trip.origin ?? settings.homeAirport, destinations: trip.airports.length <= MAX_CODES ? trip.airports : points.map((p) => p.id) };
  const its = await source.price(route, w.depart, w.ret, {
    cabin: trip.cabin, maxStops: Math.max(trip.maxStops, trip.widenedStops ?? 0), allowlist: settings.allowlist, seats: trip.seats,
  });
  const landing: Landing = (x, it) => ({ ...x, ...windowFacts(trip, x.depart, x.ret, landingOf(it.segments)) });
  const blank: PricedWindow = { depart: w.depart, ret: w.ret, price: 0, confidence: "indicative", fetchedAt: at, carrier: "", stops: 0, flightMinutes: 0, ...windowFacts(trip, w.depart, w.ret) };
  const best = bestItinerary(blank, its, settings, at, party, landing);
  return best && { window: toPriced(landing(blank, best), best, at), itinerary: best };
}

/** Up to `n` windows from `pool` (in order), apart from each other and from `chosen`: Δ days first, then just not overlapping. */
function spread<W extends DateWindow>(pool: W[], chosen: DateWindow[], n: number, delta: number): W[] {
  const out: W[] = [];
  for (const gap of [delta, 0]) {
    for (const w of pool) {
      if (out.length === n) return out;
      if (out.includes(w)) continue;
      if ([...chosen, ...out].every((t) => !windowsOverlap(w, t) && Math.abs(diffDays(t.depart, w.depart)) >= gap)) out.push(w);
    }
  }
  for (const w of pool) if (out.length < n && !out.includes(w)) out.push(w);
  return out;
}

/** A window with the season and weather of where an itinerary lands. */
type Landing = (w: PricedWindow, it: Itinerary) => PricedWindow;

/**
 * The itinerary to rank a window on: lowest cost(w) (ranking-algorithm.md §4) among the allowed ones, so an S$40
 * dearer direct evening flight beats a morning one-stop that costs a leave day and S$80 for the stop.
 */
export function bestItinerary(w: PricedWindow, its: Itinerary[], s: Settings, fetchedAt: string, party: Party = SOLO_PARTY, landing: Landing = (x) => x): Itinerary | undefined {
  if (!its.length) return undefined;
  const bestHours = Math.min(...its.map((i) => i.durationMin / 60));
  const cost = (i: Itinerary) => {
    const pw = toPriced(landing(w, i), i, fetchedAt);
    return sumCost(costOf(pw, leaveFor(pw, s).leaveDays, bestHours, s, party));
  };
  return its
    .map((i) => ({ i, c: cost(i) }))
    .sort((a, b) => a.c - b.c || a.i.priceSgd - b.i.priceSgd || a.i.durationMin - b.i.durationMin)[0].i;
}

/** A priced window as the app ranks it. Season and weather come from the window (already on `w`); the leave count from its departure time. */
export function toPriced(w: PricedWindow, it: Itinerary, fetchedAt: string): PricedWindow {
  const first = it.segments[0];
  const via = it.segments.slice(0, -1).map((s) => s.to);
  return {
    depart: w.depart,
    ret: w.ret,
    price: it.priceSgd,
    confidence: "detailed",
    fetchedAt,
    departTime: it.departTime,
    carrier: first.marketing,
    operatingCarrier: first.operating !== first.marketing ? first.operating : undefined,
    stops: it.stops,
    via: via.length ? via.join(", ") : undefined,
    flightMinutes: it.durationMin,
    segments: it.segments,
    ...(bagsExtra(it.segments) && { bagsExtra: true }),
    season: w.season,
    seasonNote: w.seasonNote,
    seasonWhy: w.seasonWhy,
    crowds: w.crowds,
    weather: w.weather,
    priceLevel: it.priceLevel,
    history: it.history,
  };
}


/** Weekly, or every 3 days in the 6 weeks before the first departure (architecture.md §5, with the spike's budget). */
export const REFRESH_EVERY_H = 7 * 24;
export const REFRESH_SOON_EVERY_H = 3 * 24;
export const SOON_DAYS = 42;
/** The cron runs daily and its time drifts; this much early still counts as due. */
const SLACK_H = 12;

/**
 * Whether the daily cron should refresh a watched trip. A trip tried in the last 20 hours waits, so a failing trip
 * is retried once a day rather than on every run.
 */
export function isDue(trip: Pick<Trip, "fetchedAt" | "earliest">, lastStartedAt: string | undefined, now: Date): boolean {
  const hoursSince = (iso: string) => (now.getTime() - Date.parse(iso)) / 3_600_000;
  if (lastStartedAt && hoursSince(lastStartedAt) < 20) return false;
  if (!trip.fetchedAt) return true;
  const today = now.toISOString().slice(0, 10);
  const every = diffDays(today, trip.earliest) <= SOON_DAYS ? REFRESH_SOON_EVERY_H : REFRESH_EVERY_H;
  return hoursSince(trip.fetchedAt) >= every - SLACK_H;
}
