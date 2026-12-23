import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isAllowed } from "@/lib/domain";
import { SAMPLE_AIRLINES } from "@/lib/data/fixtures";
import calendar from "./fixtures/serpapi-calendar.json";
import flights from "./fixtures/serpapi-flights.json";
import { airlineIdeas } from "./airline-ideas";
import type { Constraints } from "./source";
import {
  calendarQuery, carrierOf, flightsQuery, includeAirlines, keepAllowed, operatorOf, parseCalendar, parseFlights,
  priceHistory, SALE_HORIZON_DAYS, SerpApiError, searchesLeft, serpApiSource, stopsParam,
} from "./serpapi";

const C: Constraints = { cabin: "economy", maxStops: 1, allowlist: SAMPLE_AIRLINES };
const ROUTE = { origin: "SIN", destinations: ["HND", "NRT"] };

describe("SerpApi queries", () => {
  it("builds the calendar screen for one airport and one trip length", () => {
    expect(calendarQuery("SIN", "NRT", "2027-10-01", "2027-12-31", 7, C)).toMatchObject({
      engine: "google_flights_calendar", departure_id: "SIN", arrival_id: "NRT", type: "1",
      date_range_start: "2027-10-01", date_range_end: "2027-12-31", round_trip_days: "7",
      currency: "SGD", gl: "sg", travel_class: "1", stops: "2",
    });
  });

  it("builds the flights search and filters by the airlines picked", () => {
    const q = flightsQuery(ROUTE, "2027-11-19", "2027-11-25", { ...C, allowlist: ["SQ", "MU", "NH"] });
    expect(q).toMatchObject({ engine: "google_flights", outbound_date: "2027-11-19", return_date: "2027-11-25", include_airlines: "SQ,MU,NH" });
    expect(includeAirlines(["KE"])).toBe("KE,OZ"); // Asiana is part of Korean Air, and still flies under its own code
    expect(flightsQuery(ROUTE, "2027-11-19", "2027-11-25", { ...C, allowlist: [] })).not.toHaveProperty("include_airlines");
  });

  it("searches for everyone going, one adult when nobody else is", () => {
    const seats = { adults: 3, children: 1, infantsSeat: 0, infantsLap: 1 };
    for (const q of [calendarQuery("SIN", "NRT", "2027-10-01", "2027-12-31", 7, { ...C, seats }), flightsQuery(ROUTE, "2027-11-19", "2027-11-25", { ...C, seats })]) {
      expect(q).toMatchObject({ adults: "3", children: "1", infants_on_lap: "1" });
      expect(q).not.toHaveProperty("infants_in_seat");
    }
    const solo = flightsQuery(ROUTE, "2027-11-19", "2027-11-25", C);
    expect(solo).toMatchObject({ adults: "1" });
    expect(solo).not.toHaveProperty("children");
  });

  it("maps max stops onto Google's stops filter", () => {
    expect([0, 1, 2, 3].map(stopsParam)).toEqual(["1", "2", "3", "0"]);
  });
});

describe("operating carrier", () => {
  it("is the flight number's airline unless an 'Operated by' line says otherwise", () => {
    expect(carrierOf("NH 842")).toBe("NH");
    expect(operatorOf({ flight_number: "SQ 12", extensions: ["Average legroom (32 in)"] })).toBe("SQ");
    expect(operatorOf({ flight_number: "SQ 5320", extensions: ["Operated by ANA"] })).toBe("NH");
    expect(operatorOf({ flight_number: "XX 1", extensions: ["Operated by Asiana Airlines"] })).toBe("OZ");
  });

  it("reads plane_and_crew_by, and counts a parent's own subsidiary as the parent", () => {
    expect(operatorOf({ flight_number: "NH 802", plane_and_crew_by: "Air Japan" })).toBe("NH");
    expect(operatorOf({ flight_number: "JL 5050", plane_and_crew_by: "J-Air" })).toBe("JL");
    // Air Japan flying a flight sold under someone else's number is not that airline.
    expect(operatorOf({ flight_number: "SQ 9999", plane_and_crew_by: "Air Japan" })).toBe("?Air Japan");
  });

  it("marks an operator it can't map, so the allowlist rejects it", () => {
    expect(operatorOf({ flight_number: "JL 5050", extensions: ["Operated by Jetstar Japan"] })).toBe("?Jetstar Japan");
  });
});

describe("parsing", () => {
  const its = parseFlights(flights, "2027-11-19", "2027-11-25");

  it("reads every priced itinerary with segments, stops, duration and tokens", () => {
    expect(its).toHaveLength(7); // the empty one is dropped
    const sq = its[0];
    expect(sq).toMatchObject({ priceSgd: 1180, stops: 0, durationMin: 425, departTime: "22:35", priceLevel: "typical", departureToken: "dep-sq12" });
    expect(sq.segments[0]).toEqual({ from: "SIN", to: "NRT", marketing: "SQ", operating: "SQ", departs: "2027-11-19T22:35", arrives: "2027-11-20T06:40", minutes: 425 });
    expect(its.find((i) => i.priceSgd === 620)!.stops).toBe(1);
  });

  it("keeps only allowlisted operators within the stop cap", () => {
    const kept = keepAllowed(its, C).map((i) => i.segments.map((s) => s.marketing).join("+"));
    // MU (not picked), JL operated by Jetstar Japan (unknown), and the 2-stop Cathay trip are dropped.
    expect(kept).toEqual(["SQ", "NH", "TR+TR", "SQ"]);
  });

  it("reads the calendar, skipping dates without a price", () => {
    const days = parseCalendar(calendar);
    expect(days.map((d) => [d.depart, d.ret, d.priceSgd])).toEqual([
      ["2027-11-18", "2027-11-25", 1320],
      ["2027-11-19", "2027-11-26", 1180],
      ["2027-11-21", "2027-11-28", 1410],
    ]);
  });

  it("turns price history timestamps into dates", () => {
    expect(priceHistory(flights)).toEqual([{ date: "2026-11-23", price: 1290 }, { date: "2026-11-24", price: 1180 }]);
  });

  it("treats 'no results' as empty and other errors as failures", () => {
    expect(parseFlights({ error: "Google Flights hasn't returned any results for this query." }, "2027-11-19", "2027-11-25")).toEqual([]);
    expect(() => parseFlights({ error: "Invalid API key." }, "2027-11-19", "2027-11-25")).toThrow(SerpApiError);
    expect(() => parseCalendar({ error: "Your account has run out of searches." })).toThrow(SerpApiError);
  });
});

describe("adapter", () => {
  const fake = (bodies: unknown[]) => {
    const urls: string[] = [];
    const fetcher = async (url: string) => {
      urls.push(url);
      const body = bodies.shift();
      return { ok: true, status: 200, json: async () => body };
    };
    return { urls, fetcher };
  };

  it("screens each airport and distinct trip length, keeping the cheapest per date pair", async () => {
    const cheaperNrt = { prices: [{ outbound_date: "2027-11-19", return_date: "2027-11-26", price: 900 }] };
    const none = { error: "Google Flights Calendar hasn't returned any results for this query." };
    const { urls, fetcher } = fake([calendar, calendar, cheaperNrt, none, none]);
    const src = serpApiSource("test-key", fetcher);
    const days = await src.screen(ROUTE, ["2027-01-01", "2027-03-31"], [7, 6, 7], C);
    expect(src.searches).toBe(5); // the empty NRT/5 is asked again without include_airlines
    expect(urls.map((u) => { const q = new URL(u).searchParams; return `${q.get("arrival_id")}/${q.get("round_trip_days")}`; })).toEqual(["HND/6", "HND/5", "NRT/6", "NRT/5", "NRT/5"]);
    expect(new URL(urls[0]).searchParams.get("api_key")).toBe("test-key");
    expect(days.map((d) => d.priceSgd)).toEqual([1320, 900, 1410]);
  });

  it("asks again without include_airlines when the filtered calendar is empty", async () => {
    const empty = { error: "Google Flights Calendar hasn't returned any results for this query." };
    const { urls, fetcher } = fake([empty, calendar]);
    const src = serpApiSource("k", fetcher);
    const days = await src.screen({ origin: "SIN", destinations: ["ICN"] }, ["2027-03-01", "2027-04-30"], [5], C);
    expect(src.searches).toBe(2);
    expect(urls.map((u) => new URL(u).searchParams.has("include_airlines"))).toEqual([true, false]);
    expect(days.length).toBeGreaterThan(0);
  });

  it("tries a city's main airport when the city's own calendar is empty, filtered or not", async () => {
    for (const allowlist of [["SQ"], []]) {
      const { urls, fetcher } = fake([{ error: "Google Flights Calendar hasn't returned any results for this query." }, calendar]);
      await serpApiSource("k", fetcher).screen({ origin: "SIN", destinations: ["/m/04jpl"] }, ["2027-03-01", "2027-03-31"], [9], { ...C, allowlist });
      const qs = urls.map((u) => new URL(u).searchParams);
      expect(qs.map((q) => q.get("arrival_id"))).toEqual(["/m/04jpl", "LHR"]);
      expect(qs[1].has("include_airlines")).toBe(false);
    }
  });

  it("searches any airline within the stops when asked for suggestions", async () => {
    const { urls, fetcher } = fake([flights]);
    const its = await serpApiSource("k", fetcher).anyAirline(ROUTE, "2027-11-19", "2027-11-25", { ...C, maxStops: 2 });
    expect(new URL(urls[0]).searchParams.has("include_airlines")).toBe(false);
    expect(its).toHaveLength(7);
  });

  it("doesn't search dates beyond the sale horizon", async () => {
    const { urls, fetcher } = fake([calendar]);
    const far = new Date(Date.now() + (SALE_HORIZON_DAYS + 10) * 86_400_000).toISOString().slice(0, 10);
    expect(await serpApiSource("k", fetcher).screen({ origin: "SIN", destinations: ["NRT"] }, [far, far], [7], C)).toEqual([]);
    expect(urls).toHaveLength(0);
  });

  it("prices a date pair and returns only allowed itineraries", async () => {
    const { fetcher } = fake([flights]);
    const its = await serpApiSource("k", fetcher).price(ROUTE, "2027-11-19", "2027-11-25", C);
    expect(its.map((i) => i.priceSgd)).toEqual([1180, 1240, 620, 1210]);
  });

  it("passes Google's price history along with each priced itinerary", async () => {
    const { fetcher } = fake([flights]);
    const its = await serpApiSource("k", fetcher).price(ROUTE, "2027-11-19", "2027-11-25", C);
    expect(its[0].history?.length).toBe(priceHistory(flights).length);
    expect(its[0].history?.length).toBeGreaterThan(0);
  });

  it("reads the searches left from the Account API, which isn't billed", async () => {
    const { urls, fetcher } = fake([{ plan_searches_left: 237, total_searches_left: 237 }]);
    expect(await searchesLeft("k", fetcher)).toBe(237);
    expect(new URL(urls[0]).pathname).toBe("/account.json");
    const bad = fake([{ error: "Invalid API key." }]);
    await expect(searchesLeft("k", bad.fetcher)).rejects.toThrow(/Invalid API key/);
  });

  it("refuses to run without a key", () => {
    expect(() => serpApiSource("")).toThrow(/SERPAPI_KEY/);
  });
});

/* Recorded live responses from the data spike, 10 Dec 2026 (fixtures/serpapi/). */
describe("live responses", () => {
  const rec = (name: string) => JSON.parse(readFileSync(`${__dirname}/fixtures/serpapi/${name}.json`, "utf8"));

  it("with include_airlines, every result is allowlisted, Air Japan-flown ANA flights included", () => {
    const its = parseFlights(rec("outbound-tyo-cny-allowlist"), "2027-02-05", "2027-02-11");
    expect(its.length).toBe(19);
    expect(keepAllowed(its, C)).toHaveLength(19);
    const nh802 = its.find((i) => i.segments[0].marketing === "NH" && i.segments[0].departs.startsWith("2027-02-05"));
    expect(nh802?.segments[0].operating).toBe("NH");
  });

  it("without it, other airlines fill the cheap end and the operating check removes them", () => {
    const its = parseFlights(rec("outbound-tyo-jan"), "2027-01-15", "2027-01-20");
    const dropped = new Set(its.filter((i) => !keepAllowed([i], C).length).flatMap((i) => i.segments.map((s) => s.operating)));
    expect([...dropped]).toEqual(expect.arrayContaining(["ZG"]));
    expect(keepAllowed(its, C).every((i) => i.segments.every((s) => isAllowed(s.operating, C.allowlist)))).toBe(true);
  });

  it("reads Google's price level and history", () => {
    const r = rec("outbound-tyo-jan");
    expect(parseFlights(r, "2027-01-15", "2027-01-20")[0].priceLevel).toBe("typical");
    expect(priceHistory(r).length).toBe(61);
  });

  it("prices every day in a calendar search", () => {
    const days = parseCalendar(rec("calendar-nrt-feb-allowlist"));
    expect(days).toHaveLength(60);
    expect(days.every((d) => d.priceSgd > 0 && d.ret > d.depart)).toBe(true);
  });

  it("prices 92 departure dates in one search, return dates round_trip_days later (16 Dec 2026)", () => {
    const r = rec("calendar-nrt-mar-may-92");
    const days = parseCalendar(r);
    expect(days).toHaveLength(92);
    expect(days[0]).toMatchObject({ depart: "2027-03-01", ret: "2027-03-07" });
    expect(r.search_parameters.round_trip_days).toBe(6); // a 7-day window
  });

  it("prices every day for a whole city searched by its ID (London, 23 Dec 2026)", () => {
    const r = rec("calendar-london-mar");
    expect(r.search_parameters.arrival_id).toBe("/m/04jpl");
    expect(parseCalendar(r)).toHaveLength(31);
  });

  it("suggests the airlines that reach St Lucia, and names the ones it doesn't have (23 Dec 2026)", () => {
    const its = parseFlights(rec("outbound-stlucia-mar"), "2027-03-06", "2027-03-15");
    const { ideas, unlisted } = airlineIdeas(its, SAMPLE_AIRLINES);
    expect(ideas).toEqual([
      { codes: ["BA"], with: [], alliance: "Oneworld", price: 2568, stops: 1 },
      { codes: ["B6"], with: ["QR"], alliance: undefined, price: 2261, stops: 2 },
      { codes: ["UA", "AA"], with: [], alliance: undefined, price: 10180, stops: 2 },
    ].sort((a, b) => a.codes.length - b.codes.length || a.price - b.price));
    expect(unlisted).toEqual(["InterCaribbean Airways"]);
    // British Airways changes airport in London on the way: both ends are kept, so the app can say so.
    const ba = its.find((i) => i.priceSgd === 2568)!;
    expect([ba.segments[0].to, ba.segments[1].from]).toEqual(["LHR", "LGW"]);
  });

  it("treats dates not on sale yet, and the two-airport calendar, as empty", () => {
    expect(parseFlights(rec("outbound-tyo-nov"), "2027-11-19", "2027-11-25")).toEqual([]);
    expect(parseCalendar(rec("calendar-tyo-nov"))).toEqual([]);
    expect(parseCalendar(rec("calendar-tyo-feb"))).toEqual([]);
  });
});
