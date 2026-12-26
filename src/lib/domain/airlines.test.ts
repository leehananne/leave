import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AIRLINE_REGIONS, AIRLINES, ALLIANCES, airlineOf } from "./airlines";

describe("the airlines to pick from", () => {
  it("each have a logo, including the merged ones", () => {
    for (const code of Object.keys(AIRLINES)) expect(existsSync(`public/airlines/${code}.png`), code).toBe(true);
  });

  it("are listed once, with something in every alliance", () => {
    const all = AIRLINE_REGIONS.flatMap((r) => r.airlines);
    expect(new Set(all.map((a) => a.code)).size).toBe(all.length);
    for (const name of ALLIANCES) expect(all.some((a) => a.alliance === name)).toBe(true);
  });

  // An airline missing from the list can't be turned on, so every fare it flies is dropped (D-032). Peach and ZIPAIR
  // were the cheapest direct fares to Osaka and Tokyo in these recordings, and weren't on it.
  it("include every airline that flies from or to Singapore in the recorded Google Flights results", () => {
    const dir = "src/lib/fares/fixtures/serpapi/";
    const missing = new Set<string>();
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
      const r = JSON.parse(readFileSync(dir + f, "utf8")) as { best_flights?: Rec[]; other_flights?: Rec[] };
      for (const it of [...(r.best_flights ?? []), ...(r.other_flights ?? [])]) for (const s of it.flights) {
        const code = s.flight_number.split(" ")[0];
        if ((s.departure_airport.id === "SIN" || s.arrival_airport.id === "SIN") && !airlineOf(code)) missing.add(`${code} ${s.airline}`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("include the airlines from Changi that were missing", () => {
    for (const code of ["MM", "ZG", "JX", "7C", "TW", "OD", "FD", "PG"]) expect(airlineOf(code), code).toBeDefined();
    expect(airlineOf("MM")?.bagsExtra).toBe(true);
  });
});

type Rec = { flights: { flight_number: string; airline: string; departure_airport: { id: string }; arrival_airport: { id: string } }[] };
