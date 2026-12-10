import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/domain";
import calendar from "./fixtures/serpapi-calendar.json";
import flights from "./fixtures/serpapi-flights.json";
import type { Constraints } from "./source";
import {
  calendarQuery, carrierOf, flightsQuery, includeAirlines, keepAllowed, operatorOf, parseCalendar, parseFlights,
  priceHistory, SerpApiError, serpApiSource, stopsParam,
} from "./serpapi";

const C: Constraints = { cabin: "economy", maxStops: 1, allowlist: DEFAULT_SETTINGS.allowlist };
const ROUTE = { origin: "SIN", destinations: ["HND", "NRT"] };

describe("SerpApi queries", () => {
  it("builds the calendar screen for one trip length", () => {
    expect(calendarQuery(ROUTE, "2027-10-01", "2027-12-31", 7, C)).toMatchObject({
      engine: "google_flights_calendar", departure_id: "SIN", arrival_id: "HND,NRT", type: "1",
      date_range_start: "2027-10-01", date_range_end: "2027-12-31", round_trip_days: "7",
      currency: "SGD", gl: "sg", travel_class: "1", stops: "2",
    });
  });

  it("builds the flights search and never sends excluded airlines", () => {
    const q = flightsQuery(ROUTE, "2027-11-19", "2027-11-25", { ...C, allowlist: ["SQ", "MU", "NH"] });
    expect(q).toMatchObject({ engine: "google_flights", outbound_date: "2027-11-19", return_date: "2027-11-25", include_airlines: "SQ,NH" });
    expect(includeAirlines(["QF", "CX"])).toBe("CX");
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
    expect(sq.segments[0]).toEqual({ from: "SIN", to: "NRT", marketing: "SQ", operating: "SQ", departs: "2027-11-19T22:35", arrives: "2027-11-20T06:40" });
    expect(its.find((i) => i.priceSgd === 620)!.stops).toBe(1);
  });

  it("keeps only allowlisted operators within the stop cap", () => {
    const kept = keepAllowed(its, C).map((i) => i.segments.map((s) => s.marketing).join("+"));
    // MU (excluded), JL operated by Jetstar Japan (unknown), and the 2-stop Cathay trip are dropped.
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

  it("screens one calendar search per distinct trip length and counts searches", async () => {
    const { urls, fetcher } = fake([calendar, calendar]);
    const src = serpApiSource("test-key", fetcher);
    const days = await src.screen(ROUTE, ["2027-10-01", "2027-12-31"], [7, 6, 7], C);
    expect(src.searches).toBe(2);
    expect(days).toHaveLength(6);
    expect(new URL(urls[0]).searchParams.get("api_key")).toBe("test-key");
    expect(urls.map((u) => new URL(u).searchParams.get("round_trip_days"))).toEqual(["7", "6"]);
  });

  it("prices a date pair and returns only allowed itineraries", async () => {
    const { fetcher } = fake([flights]);
    const its = await serpApiSource("k", fetcher).price(ROUTE, "2027-11-19", "2027-11-25", C);
    expect(its.map((i) => i.priceSgd)).toEqual([1180, 1240, 620, 1210]);
  });

  it("refuses to run without a key", () => {
    expect(() => serpApiSource("")).toThrow(/SERPAPI_KEY/);
  });
});
