import { describe, expect, it } from "vitest";
import { addDays, DEFAULT_SETTINGS, diffDays, missesNoSchool, partyOf, windowsOverlap, type ISODate } from "@/lib/domain";
import { SAMPLE_AIRLINES, SAMPLE_PEOPLE } from "@/lib/data/fixtures";
import { bestItinerary, isDue, PRICE_MAX, PRICE_TOP, planRefresh, priceOne, runRefresh, toPriced } from "./refresh";
import { SALE_HORIZON_DAYS } from "./serpapi";
import type { Constraints, DatePrice, FareSource, Itinerary, Route } from "./source";

const TODAY = "2026-12-16";
const S = { ...DEFAULT_SETTINGS, allowlist: SAMPLE_AIRLINES };

const japan = {
  name: "Japan", countryCode: "JP", activity: "foliage" as const, airports: ["HND", "NRT", "KIX"],
  lengths: [5, 6, 7, 8], earliest: "2027-10-01", latest: "2027-11-11", months: [10, 11, 12],
  cabin: "economy" as const, maxStops: 1, origin: "SIN",
};

const itinerary = (depart: ISODate, ret: ISODate, price: number, over: Partial<Itinerary> = {}): Itinerary => ({
  depart, ret, priceSgd: price, stops: 0, durationMin: 420, departTime: "20:35", priceLevel: "typical",
  segments: [{ from: "SIN", to: "HND", marketing: "NH", operating: "NH", departs: `${depart}T20:35`, arrives: `${addDays(depart, 1)}T04:40` }],
  ...over,
});

/**
 * A fare source with a price for every departure date: cheaper mid-week and on KIX, with a dip on `cheapDays`.
 * `noItinerary` dates have calendar prices but no allowlisted flights. `minStops`: nothing has fewer. `any`: what other airlines fly.
 */
function fakeSource(opts: { cheapDays?: ISODate[]; noItinerary?: ISODate[]; emptyCalendar?: boolean; minStops?: number; any?: Itinerary[] } = {}) {
  const screens: { airport: string; range: [ISODate, ISODate]; lengths: number[] }[] = [];
  const prices: { depart: ISODate; ret: ISODate; destinations: string[]; maxStops: number }[] = [];
  const base = (d: ISODate) => 700 + (Number(d.slice(8, 10)) % 7) * 20 - (opts.cheapDays?.includes(d) ? 300 : 0);
  const source: FareSource & { searches: number } = {
    id: "serpapi",
    searches: 0,
    async screen(route: Route, range: [ISODate, ISODate], lengths: number[], _c: Constraints): Promise<DatePrice[]> {
      source.searches++;
      screens.push({ airport: route.destinations[0], range, lengths });
      if (opts.emptyCalendar) return [];
      const out: DatePrice[] = [];
      for (let d = range[0]; d <= range[1]; d = addDays(d, 1)) {
        const p = base(d) + (route.destinations[0] === "KIX" ? -40 : 0);
        out.push({ depart: d, ret: addDays(d, lengths[0] - 1), priceSgd: p, currency: "SGD", priceNative: p });
      }
      return out;
    },
    async price(route: Route, depart: ISODate, ret: ISODate, c: Constraints): Promise<Itinerary[]> {
      source.searches++;
      prices.push({ depart, ret, destinations: route.destinations, maxStops: c.maxStops });
      if (opts.noItinerary?.includes(depart) || c.maxStops < (opts.minStops ?? 0)) return [];
      if (opts.minStops) return [itinerary(depart, ret, base(depart), { stops: opts.minStops, durationMin: 1860 })];
      return [itinerary(depart, ret, base(depart) + 60), itinerary(depart, ret, base(depart) + 15, { durationMin: 610, stops: 1 })];
    },
    async anyAirline(): Promise<Itinerary[]> {
      source.searches++;
      return opts.any ?? [];
    },
  };
  return { source, screens, prices };
}

describe("planRefresh", () => {
  it("screens the middle trip length over the on-sale departures, one range per city or airport", () => {
    const p = planRefresh(japan, TODAY);
    expect(p.screenLength).toBe(6);
    // Horizon: 16 Dec 2026 + 330 days = 12 Nov 2027.
    expect(p.ranges).toEqual([["2027-10-01", "2027-11-07"]]);
    expect(p.windows.every((w) => w.depart <= "2027-11-12")).toBe(true);
    expect(p.maxSearches).toBe(2 * 1 * 2 + 6); // Tokyo (both airports, one search) and Osaka, each asked twice at most; six Flights searches when widening
    expect(planRefresh({ ...japan, maxStops: 2 }, TODAY).maxSearches).toBe(2 * 1 * 2 + PRICE_MAX);
  });

  it("adds later dates as they go on sale, and never prices a return that isn't", () => {
    const season = { ...japan, earliest: "2027-11-01", latest: "2028-01-07", months: [11, 12] };
    // Tokyo's leaves peak around 28 Nov: out of reach on 16 Dec, searched by mid-January.
    expect(planRefresh(season, TODAY).ranges).toEqual([["2027-11-01", "2027-11-07"]]);
    expect(planRefresh(season, TODAY).windows.every((w) => w.ret <= addDays(TODAY, SALE_HORIZON_DAYS))).toBe(true);
    expect(planRefresh(season, "2027-01-15").ranges).toEqual([["2027-11-01", "2027-12-07"]]);
  });

  it("splits departures more than 92 days apart into separate ranges, and joins nearer ones", () => {
    const apart = planRefresh({ ...japan, airports: ["ICN"], earliest: "2027-03-01", latest: "2027-10-31", lengths: [5], months: [3, 10] }, TODAY);
    expect(apart.ranges).toEqual([["2027-03-01", "2027-03-31"], ["2027-10-01", "2027-10-27"]]);
    const near = planRefresh({ ...japan, airports: ["ICN"], earliest: "2027-03-01", latest: "2027-05-31", lengths: [5], months: [3, 5] }, TODAY);
    expect(near.ranges).toEqual([["2027-03-01", "2027-05-27"]]);
    expect(diffDays("2027-03-01", "2027-05-27")).toBeLessThan(92);
  });

  it("only searches school holidays when someone can't miss school", () => {
    const p = planRefresh({ ...japan, earliest: "2027-05-01", latest: "2027-07-31", lengths: [6], months: [5, 6, 7], schoolHolidays: true }, TODAY);
    expect(p.ranges).toEqual([["2027-05-29", "2027-06-22"]]);
    expect(p.windows.every(missesNoSchool)).toBe(true);
  });

  it("knows when nothing is on sale yet", () => {
    const p = planRefresh({ ...japan, earliest: "2027-12-01", latest: "2027-12-31", months: [12] }, TODAY);
    expect(p.windows).toEqual([]);
    expect(p.notOnSaleYet).toBe(true);
    expect(p.maxSearches).toBe(0);
  });
});

describe("runRefresh", () => {
  it("screens, prices the top 3 spread apart, and ranks them", async () => {
    const { source, screens, prices } = fakeSource({ cheapDays: ["2027-10-13", "2027-10-14", "2027-11-03"] });
    const stages: string[] = [];
    const out = await runRefresh(japan, S, source, TODAY, { onStage: (s) => void stages.push(s), now: () => "2026-12-16T10:00:00Z" });

    expect(screens.map((s) => `${s.airport} ${s.range.join("→")} ${s.lengths}`)).toEqual([
      "/m/07dfk 2027-10-01→2027-11-07 6", "KIX 2027-10-01→2027-11-07 6",
    ]);
    // KIX is cheapest every day here, so it wins each departure date.
    expect(out.screened.every((d) => d.airport === "KIX")).toBe(true);
    expect(out.screened).toHaveLength(38);

    expect(prices).toHaveLength(PRICE_TOP);
    expect(prices.every((p) => p.destinations.join() === "HND,NRT,KIX")).toBe(true);
    const ws = out.priced.map((p) => p.window);
    for (const a of ws) for (const b of ws) if (a !== b) {
      expect(windowsOverlap(a, b)).toBe(false);
      expect(Math.abs(diffDays(a.depart, b.depart))).toBeGreaterThanOrEqual(S.diversityDays);
    }
    // The lowest-cost itinerary wins, not the lowest fare: +60 direct beats +15 with a stop and 3 more hours.
    expect(ws.every((w) => w.confidence === "detailed" && w.stops === 0)).toBe(true);
    expect(out.ranking.top).toHaveLength(3);
    expect(out.ranking.top[0].rank).toBe(1);
    expect(out.noFaresReason).toBeUndefined();
    expect(stages).toEqual(["pricing", "ranking"]);
    expect(source.searches).toBe(2 + 3);
  });

  it("replaces a window with no allowlisted itinerary, within the search cap", async () => {
    const first = await runRefresh(japan, S, fakeSource().source, TODAY);
    const missing = first.priced[0].window.depart;
    const { source, prices } = fakeSource({ noItinerary: [missing] });
    const out = await runRefresh(japan, S, source, TODAY);
    expect(prices.length).toBe(4);
    expect(out.priced).toHaveLength(3);
    expect(out.priced.some((p) => p.window.depart === missing)).toBe(false);
  });

  it("stops at PRICE_MAX Flights searches when itineraries keep missing", async () => {
    const [found] = (await runRefresh(japan, S, fakeSource().source, TODAY)).priced;
    const { source, prices } = fakeSource({ noItinerary: every.filter((d) => d !== found.window.depart) });
    const out = await runRefresh(japan, S, source, TODAY);
    expect(prices).toHaveLength(PRICE_MAX);
    expect(out.priced.map((p) => p.window.depart)).toEqual([found.window.depart]);
    expect(out.widenedStops).toBeUndefined();
  });

  it("takes two stops when nothing has fewer, and says how many", async () => {
    const { source, prices } = fakeSource({ minStops: 2 });
    const out = await runRefresh(japan, S, source, TODAY);
    expect(prices.map((p) => p.maxStops)).toEqual([1, 1, 1, 2, 2, 2]);
    expect(source.searches).toBeLessThanOrEqual(out.plan.maxSearches);
    expect(out.priced).toHaveLength(3);
    expect(out.widenedStops).toBe(2);
    expect(out.noFaresReason).toBeUndefined();
  });

  const seg = (from: string, to: string, code: string) => ({ from, to, marketing: code, operating: code, departs: "", arrives: "" });
  const every = Array.from({ length: 60 }, (_, i) => addDays("2027-10-01", i));

  it("suggests airlines to turn on when none of the person's fly there", async () => {
    const via = (price: number, codes: string[]) => itinerary("2027-10-13", "2027-10-18", price, { stops: codes.length - 1, segments: codes.map((c, i) => seg(`A${i}`, `A${i + 1}`, c)) });
    const { source, prices } = fakeSource({ noItinerary: every, any: [via(900, ["BA", "BA"]), via(700, ["BA", "UA"]), via(800, ["NH", "UA"]), via(950, ["BA"]), via(500, ["JY"])] });
    const out = await runRefresh(japan, S, source, TODAY);
    expect(prices.map((p) => p.maxStops)).toEqual([1, 1, 1, 2]);
    expect(source.searches).toBeLessThanOrEqual(out.plan.maxSearches);
    expect(out.priced).toEqual([]);
    expect(out.airlineIdeas).toEqual([
      { codes: ["UA"], with: ["NH"], alliance: "Star Alliance", price: 800, stops: 1 },
      { codes: ["BA"], with: [], alliance: "Oneworld", price: 900, stops: 1 },
    ]);
    expect(out.noFaresReason).toBe("None of your airlines fly SIN–Tokyo/KIX in these dates, even with 2 stops.");
  });

  it("names the airlines it can't offer when only those fly there", async () => {
    const { source } = fakeSource({ noItinerary: every, any: [itinerary("2027-10-13", "2027-10-18", 500, { segments: [{ ...seg("SIN", "HND", "JY"), airline: "InterCaribbean" }] })] });
    const out = await runRefresh(japan, S, source, TODAY);
    expect(out.airlineIdeas).toBeUndefined();
    expect(out.noFaresReason).toMatch(/aren't in my list: InterCaribbean\.$/);
  });

  it("still looks when the calendar has no fares, and says so when there's nothing at all", async () => {
    const { source, prices } = fakeSource({ emptyCalendar: true, noItinerary: every });
    const out = await runRefresh(japan, S, source, TODAY);
    expect(prices.map((p) => p.maxStops)).toEqual([2]);
    expect(out.noFaresReason).toBe("Google Flights shows no fares for SIN–Tokyo/KIX in these dates.");
    const wide = await runRefresh(japan, S, fakeSource({ emptyCalendar: true, minStops: 2 }).source, TODAY);
    expect(wide.priced).toHaveLength(3);
    expect(wide.widenedStops).toBe(2);
  });

  it("searches nothing until an airline is on", async () => {
    const { source } = fakeSource();
    const out = await runRefresh(japan, DEFAULT_SETTINGS, source, TODAY);
    expect(source.searches).toBe(0);
    expect(out.noFaresReason).toMatch(/^Pick the airlines you fly first/);
  });

  it("searches nothing when the dates aren't on sale yet", async () => {
    const { source } = fakeSource();
    const out = await runRefresh({ ...japan, earliest: "2027-12-01", latest: "2027-12-31", months: [12] }, S, source, TODAY);
    expect(source.searches).toBe(0);
    expect(out.noFaresReason).toMatch(/^Not on sale yet/);
  });

  it("says when no school holidays are left", async () => {
    const { source } = fakeSource();
    const out = await runRefresh({ ...japan, earliest: "2027-04-01", latest: "2027-04-30", months: [4], schoolHolidays: true }, S, source, TODAY);
    expect(source.searches).toBe(0);
    expect(out.noFaresReason).toMatch(/^No school holidays left/);
  });

  it("searches for the group and ranks on the fare per person", async () => {
    const [mum, dad] = SAMPLE_PEOPLE;
    const seats = { adults: 3, children: 0, infantsSeat: 0, infantsLap: 0 };
    const trip = { ...japan, people: [mum.id, dad.id], seats };
    const asked: Constraints[] = [];
    const { source } = fakeSource();
    const price = source.price;
    source.price = (r, d, t, c) => { asked.push(c); return price(r, d, t, c); };
    const out = await runRefresh(trip, S, source, TODAY, { party: partyOf(trip, SAMPLE_PEOPLE) });
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((c) => c.seats === seats)).toBe(true);
    for (const w of out.ranking.all) expect(w.components.price).toBeCloseTo(w.price / 3);
    expect(out.ranking.top[0].components.weather).toBeDefined();
  });

  it("drops windows over the trip's leave limit", async () => {
    const out = await runRefresh({ ...japan, maxLeave: 0 }, S, fakeSource().source, TODAY);
    expect(out.priced).toEqual([]);
    expect(out.noFaresReason).toMatch(/more than 0 leave days/);
  });
});

describe("toPriced", () => {
  it("names the airline, the operator when different, the layovers and keeps Google's history", () => {
    const it2 = itinerary("2027-10-13", "2027-10-18", 820, {
      stops: 1, durationMin: 610, history: [{ date: "2026-12-01", price: 900 }],
      segments: [
        { from: "SIN", to: "TPE", marketing: "BR", operating: "BR", departs: "2027-10-13T08:00", arrives: "2027-10-13T12:40" },
        { from: "TPE", to: "NRT", marketing: "NH", operating: "BR", departs: "2027-10-13T14:00", arrives: "2027-10-13T18:20" },
      ],
    });
    const base = { depart: "2027-10-13", ret: "2027-10-18", price: 700, confidence: "indicative" as const, fetchedAt: "", carrier: "", stops: 0, flightMinutes: 0, season: 0.8, seasonNote: "In season" };
    expect(toPriced(base, it2, "2026-12-16T10:00:00Z")).toMatchObject({
      price: 820, confidence: "detailed", carrier: "BR", operatingCarrier: undefined, stops: 1, via: "TPE",
      flightMinutes: 610, departTime: "20:35", season: 0.8, history: [{ date: "2026-12-01", price: 900 }],
    });
    const codeshare = itinerary("2027-10-13", "2027-10-18", 700, { segments: [{ from: "SIN", to: "NRT", marketing: "NH", operating: "SQ", departs: "x", arrives: "y" }] });
    expect(toPriced(base, codeshare, "").operatingCarrier).toBe("SQ");
  });
});

describe("isDue", () => {
  const now = new Date("2026-12-16T19:20:00Z");
  const far = { earliest: "2027-10-01" };
  it("refreshes a never-priced trip, then weekly", () => {
    expect(isDue({ ...far, fetchedAt: undefined }, undefined, now)).toBe(true);
    expect(isDue({ ...far, fetchedAt: "2026-12-10T07:00:00Z" }, undefined, now)).toBe(true); // 6.5 days ago: within 12 h of a week
    expect(isDue({ ...far, fetchedAt: "2026-12-10T19:00:00Z" }, undefined, now)).toBe(false); // 6 days ago
    expect(isDue({ ...far, fetchedAt: "2026-12-12T19:00:00Z" }, undefined, now)).toBe(false);
  });
  it("every 3 days within 6 weeks of the first departure", () => {
    const soon = { earliest: "2027-01-20", fetchedAt: "2026-12-13T19:00:00Z" };
    expect(isDue(soon, undefined, now)).toBe(true);
    expect(isDue({ ...soon, fetchedAt: "2026-12-15T19:00:00Z" }, undefined, now)).toBe(false);
  });
  it("tries a trip at most once a day, so a failing one isn't retried every run", () => {
    expect(isDue({ ...far, fetchedAt: undefined }, "2026-12-16T08:00:00Z", now)).toBe(false);
    expect(isDue({ ...far, fetchedAt: undefined }, "2026-12-15T19:00:00Z", now)).toBe(true);
  });
});

describe("bestItinerary", () => {
  const w = { depart: "2027-10-13", ret: "2027-10-17", price: 0, confidence: "indicative" as const, fetchedAt: "", carrier: "", stops: 0, flightMinutes: 0, season: 1, seasonNote: "" };
  const morning = (price: number, stops = 0) => itinerary("2027-10-13", "2027-10-17", price, { departTime: "08:40", stops, durationMin: stops ? 610 : 420 });
  const evening = (price: number) => itinerary("2027-10-13", "2027-10-17", price, { departTime: "22:05" });
  it("weighs leave and stops with the fare, as the ranking does", () => {
    // Wed 13 Oct: an evening departure saves the day's leave (λ = S$200 by default).
    expect(bestItinerary(w, [morning(600), evening(700)], S, "")?.departTime).toBe("22:05");
    expect(bestItinerary(w, [morning(600, 1), morning(640)], S, "")?.stops).toBe(0);
    // A big enough fare gap still wins.
    expect(bestItinerary(w, [morning(400), evening(700)], S, "")?.priceSgd).toBe(400);
    expect(bestItinerary(w, [], S, "")).toBeUndefined();
  });
});

describe("priceOne", () => {
  const w = { depart: "2027-10-20", ret: "2027-10-25" };

  it("prices one set of dates with one search, and keeps the best allowed flight", async () => {
    const { source, prices } = fakeSource();
    const found = await priceOne(japan, w, S, source);
    expect(source.searches).toBe(1);
    expect(prices).toEqual([{ ...w, destinations: ["HND", "NRT", "KIX"], maxStops: 1 }]);
    expect(found?.window).toMatchObject({ ...w, carrier: "NH", confidence: "detailed", departTime: "20:35" });
    expect(found!.window.price).toBe(found!.itinerary.priceSgd);
    expect(found!.window.seasonNote).toBe("Out of season"); // 20 Oct is weeks before Tokyo turns
  });

  it("allows the stops the trip was widened to, and finds nothing when no airline of theirs flies", async () => {
    const hard = fakeSource({ minStops: 2 });
    expect(await priceOne(japan, w, S, hard.source)).toBeUndefined();
    expect((await priceOne({ ...japan, widenedStops: 2 }, w, S, hard.source))?.window.stops).toBe(2);
    expect(await priceOne(japan, w, S, fakeSource({ noItinerary: [w.depart] }).source)).toBeUndefined();
  });
});
