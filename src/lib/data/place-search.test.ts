import { describe, expect, it } from "vitest";
import names from "./airport-names.json";
import codes from "./airports.json";
import { METROS } from "./metros";
import { PLACES } from "./places";
import { buildIndex, pick, picksOf, placeFor, searchPlaces } from "./place-search";

const index = buildIndex(names);
const look = (q: string) => searchPlaces(index, q, "SIN");
const labels = (q: string) => look(q).cities.map((c) => c.city.label);

describe("place search", () => {
  it("has every airport in the code list, and every city the app already names", () => {
    const listed = index.cities.flatMap((c) => c.airports.map((a) => a.code)).sort();
    expect(listed).toEqual(Object.values(codes).flatMap((s) => s.split(" ")).sort());
    for (const p of PLACES) for (const c of p.cities) expect(index.cities.find((x) => x.label === c.label && x.countryCode === p.countryCode)?.airports.map((a) => a.code)).toEqual(expect.arrayContaining(c.codes));
    for (const m of METROS) expect(index.cities.find((x) => x.label === m.name && x.countryCode === m.countryCode)?.airports.map((a) => a.code)).toEqual(m.codes);
  });

  it("lists a country's cities, the app's own first, by any of its names", () => {
    expect(look("Japan").heading).toBe("Japan");
    expect(labels("japan").slice(0, 3)).toEqual(["Tokyo", "Osaka", "Sapporo"]);
    for (const [q, name] of [["uk", "United Kingdom"], ["USA", "United States"], ["Türkiye", "Turkey"], ["south korea", "Korea"], ["portug", "Portugal"]]) expect(look(q).heading).toBe(name);
    expect(labels("USA").slice(0, 12)).toContain("New York");
    expect(look("USA").more).toBeGreaterThan(100);
  });

  it("finds St Lucia however it's written", () => {
    for (const q of ["st lucia", "St. Lucia", "Saint Lucia", "saint luc"]) {
      expect(look(q).heading).toBe("Saint Lucia");
      expect(look(q).cities.flatMap((c) => c.city.airports.map((a) => a.code)).sort()).toEqual(["SLU", "UVF"]);
    }
  });

  it("finds cities as they're typed, bigger ones first, and countries to choose from", () => {
    expect(labels("lond")[0]).toBe("London");
    expect(look("lond").cities[0].city.airports.map((a) => a.code)).toEqual(["LHR", "LGW", "STN", "LTN", "LCY", "SEN"]);
    expect(labels("par")[0]).toBe("Paris");
    expect(labels("york")).toContain("New York");
    expect(labels("reykjavik")).toEqual(["Reykjavík"]);
    expect(look("fran")).toMatchObject({ countries: ["France"] });
    expect(labels("fran")).toContain("Frankfurt");
    expect(labels("portland")).toEqual(expect.arrayContaining(["Portland, Oregon", "Portland, Maine"]));
  });

  it("finds one airport by code or name", () => {
    expect(look("HND").cities[0]).toMatchObject({ city: { label: "Tokyo" }, only: "HND" });
    expect(look("haneda").cities).toMatchObject([{ city: { label: "Tokyo" }, only: "HND" }]);
    expect(look("lhr").cities[0].only).toBe("LHR");
  });

  it("knows a few regions, leaves out home, and finds nothing for an idea", () => {
    expect(look("Hokkaido")).toMatchObject({ heading: "Hokkaido" });
    expect(labels("Hokkaido")[0]).toBe("Sapporo");
    expect(labels("hawaii")[0]).toBe("Honolulu");
    expect(look("Singapore")).toEqual({ countries: [], cities: [], more: 0 });
    expect(look("somewhere warm")).toEqual({ countries: [], cities: [], more: 0 });
    expect(look(" ").cities).toEqual([]);
  });
});

describe("picks", () => {
  it("shows a whole city as one, and works before the names load", () => {
    expect(picksOf(["HND", "NRT", "KIX", "FUK"]).map((p) => p.label)).toEqual(["Tokyo · all airports", "Osaka · KIX", "Fukuoka · FUK"]);
    expect(picksOf(["LIS"]).map((p) => p.label)).toEqual(["LIS"]);
    expect(picksOf(["LIS"], index).map((p) => p.label)).toEqual(["Lisbon · LIS"]);
  });

  it("makes a place with the picks as its cities, and names the trip", () => {
    expect(placeFor({ countryCode: "LC", codes: ["UVF", "SLU"] }, index)).toEqual({
      name: "Saint Lucia", place: { name: "Saint Lucia", countryCode: "LC", localName: undefined, cities: [{ label: "Vieux Fort · UVF", codes: ["UVF"] }, { label: "Castries · SLU", codes: ["SLU"] }] },
    });
    expect(placeFor({ countryCode: "JP", codes: ["HND"] })).toMatchObject({ name: "Tokyo", place: { name: "Japan", localName: "日本" } });
    expect(placeFor({ countryCode: "JP", codes: ["HND"], via: "Japan" }).name).toBe("Japan");
    expect(placeFor({ countryCode: "JP", codes: ["HND", "FUK"], name: "Ramen run" }).name).toBe("Ramen run");
  });

  it("switches cities and airports on and off", () => {
    const tokyo = index.cities.find((c) => c.label === "Tokyo")!, fukuoka = index.cities.find((c) => c.label === "Fukuoka")!, seoul = index.cities.find((c) => c.label === "Seoul")!;
    const all = pick(undefined, tokyo, undefined, "Japan");
    expect(all).toEqual({ countryCode: "JP", codes: ["HND", "NRT"], via: "Japan" });
    expect(pick(all, tokyo, "NRT", "Japan")?.codes).toEqual(["NRT"]);
    expect(pick(pick(all, tokyo, "NRT"), tokyo, "HND")?.codes).toEqual(["HND", "NRT"]);
    expect(pick(all, tokyo)).toBeUndefined();
    expect(pick(all, fukuoka, "FUK")).toMatchObject({ codes: ["HND", "NRT", "FUK"], via: undefined });
    expect(pick(pick(all, fukuoka, "FUK"), fukuoka, "FUK")?.codes).toEqual(["HND", "NRT"]);
    expect(pick(all, seoul, "ICN")).toMatchObject({ countryCode: "KR", codes: ["ICN"] });
  });
});
