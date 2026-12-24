import { describe, expect, it } from "vitest";
import { findPlace, type Place } from "./places";
import { bestMonths, crowdsIn, landingOf, monthScores, noSeason, seasonFit, seasonWords, windowFacts } from "./season";
import type { Activity } from "./types";

const TOKYO = ["HND", "NRT"], OSAKA = ["KIX"];
const trip = (activity: Activity, airports: string[], months?: number[]) => ({ activity, airports, months });
const place = (country: string, ...cities: string[]): Place => {
  const p = findPlace(country)!.place;
  return { ...p, cities: p.cities.filter((c) => cities.includes(c.label.split(" · ")[0])) };
};

describe("seasonFit", () => {
  it("scores foliage by how close the dates are to the usual peak", () => {
    expect(seasonFit(trip("foliage", TOKYO), "2027-10-02", "2027-10-09")).toEqual({ season: 0, seasonNote: "Out of season", seasonWhy: "7 weeks before peak colour" });
    expect(seasonFit(trip("foliage", TOKYO), "2027-11-13", "2027-11-20")).toMatchObject({ seasonNote: "Edge of season", seasonWhy: "1 week before peak colour" });
    expect(seasonFit(trip("foliage", TOKYO), "2027-11-20", "2027-11-27")).toEqual({ season: 0.99, seasonNote: "In season", seasonWhy: "Peak colour" });
    expect(seasonFit(trip("foliage", ["CTS"]), "2027-11-20", "2027-11-27")).toMatchObject({ season: 0.32, seasonWhy: "2 weeks after peak colour" });
    // Clipping the last day of the peak isn't being there for it.
    expect(seasonFit(trip("foliage", [...TOKYO, ...OSAKA]), "2027-12-10", "2027-12-16")).toMatchObject({ seasonNote: "Edge of season", seasonWhy: "1 week after peak colour" });
    expect(seasonFit(trip("foliage", TOKYO), "2027-06-01", "2027-06-08").seasonWhy).toBe("No autumn colour");
  });

  it("scores beaches on rain and warmth, and cities on comfort", () => {
    expect(seasonFit(trip("beach", ["USM"]), "2027-12-04", "2027-12-11")).toMatchObject({ season: 0, seasonNote: "Out of season" });
    expect(seasonFit(trip("beach", ["USM"]), "2027-03-05", "2027-03-12")).toEqual({ season: 1, seasonNote: "In season", seasonWhy: "Dry, highs of 30°" });
    expect(seasonFit(trip("beach", ["DPS"]), "2027-10-02", "2027-10-09").season).toBe(1);
    expect(seasonFit(trip("city", ["ICN"]), "2027-04-17", "2027-04-24").season).toBe(0.98);
    expect(seasonFit(trip("city", ["ICN"]), "2027-07-17", "2027-07-24").season).toBe(0.49);
  });

  it("calls a place's own best weeks in season, though its score stays lower than a milder place's", () => {
    const bangkok = seasonFit(trip("city", ["BKK"]), "2027-12-10", "2027-12-17");
    expect(bangkok.seasonNote).toBe("In season");
    expect(bangkok.season).toBeLessThan(0.75);
  });

  it("works across the new year", () => {
    expect(seasonFit(trip("skiing", ["ICN"]), "2027-12-29", "2028-01-04")).toMatchObject({ seasonNote: "In season" });
    expect(seasonFit(trip("skiing", ["ICN"]), "2027-07-01", "2027-07-07")).toEqual({ season: 0, seasonNote: "Out of season", seasonWhy: "Lifts are shut" });
  });

  it("uses the city flown into when that's known, and the average of the trip's cities until then", () => {
    const both = trip("foliage", [...TOKYO, "CTS"]);
    const at = (landing?: string[]) => seasonFit(both, "2027-11-06", "2027-11-10", landing).season;
    expect(at(["CTS"])).toBeGreaterThan(0.95);
    expect(at(["NRT"])).toBeLessThan(0.2);
    expect(at()).toBeGreaterThan(at(["NRT"]));
    expect(at()).toBeLessThan(at(["CTS"]));
    expect(landingOf([{ from: "SIN", to: "ICN" }, { from: "ICN", to: "CTS" }] as never)).toEqual(["CTS"]);
    expect(landingOf()).toEqual([]);
  });

  it("still ranks dates inside the months someone picked", () => {
    const picked = trip("foliage", TOKYO, [11]);
    expect(seasonFit(picked, "2027-11-22", "2027-11-28").season).toBeGreaterThan(seasonFit(picked, "2027-11-01", "2027-11-07").season);
  });

  it("uses the person's months where there's no season data", () => {
    const taipei = trip("foliage", ["TPE"], [3, 4]);
    expect(seasonFit(taipei, "2027-04-02", "2027-04-07")).toEqual({ season: 1, seasonNote: "In your months" });
    expect(seasonFit(taipei, "2027-04-28", "2027-05-03")).toEqual({ season: 0.5, seasonNote: "Partly in your months" });
    expect(seasonFit({ ...taipei, months: undefined }, "2027-04-02", "2027-04-07")).toEqual({ season: 0.5, seasonNote: "" });
  });
});

describe("crowds", () => {
  it("are a note that leaves the score alone", () => {
    const osaka = { ...trip("city", OSAKA), countryCode: "JP" };
    const golden = windowFacts(osaka, "2027-05-01", "2027-05-05");
    expect(golden.crowds).toBe("Golden Week");
    expect(golden.season).toBe(seasonFit(osaka, "2027-05-01", "2027-05-05").season);
    expect(crowdsIn("JP", "2027-06-05", "2027-06-12")).toBeUndefined();
    expect(crowdsIn("KR", "2027-02-06", "2027-02-12")).toBe("Lunar New Year");
  });
});

describe("bestMonths", () => {
  it.each<[Activity, string[], number[]]>([
    ["foliage", TOKYO, [11, 12]], ["foliage", OSAKA, [11, 12]], ["foliage", ["CTS"], [10, 11]], ["foliage", ["ICN"], [10, 11]], ["foliage", ["ZQN"], [4, 5]],
    ["beach", ["HKT"], [12, 1, 2, 3]], ["beach", ["KBV"], [1, 2, 3]], ["beach", ["DPS"], [6, 7, 8, 9]],
    ["city", ["BKK"], [11, 12, 1]],
    ["skiing", TOKYO, [1, 2, 3]], ["skiing", ["ICN"], [12, 1, 2, 3]], ["skiing", ["SYD"], [8, 9]], ["skiing", ["ZQN"], [7, 8, 9]],
    ["hiking", TOKYO, [7, 8, 9]], ["hiking", ["KTM"], [10, 11]], ["hiking", ["ZQN"], [12, 1, 2, 3]],
  ])("%s at %s", (activity, airports, months) => expect(bestMonths(activity, airports)).toEqual(months));

  it("has none without data, or where it's never the season", () => {
    expect(bestMonths("foliage", ["TPE"])).toBeUndefined();
    expect(bestMonths("beach", ["ZQN"])).toBeUndefined();
    expect(monthScores("beach", ["ZQN"])).toBeUndefined();
  });

  it("matches the bars: every best month scores higher than the worst of the rest", () => {
    const scores = monthScores("beach", ["USM"])!, best = bestMonths("beach", ["USM"])!;
    expect(scores).toHaveLength(12);
    expect(Math.min(...best.map((m) => scores[m - 1]))).toBeGreaterThan(Math.min(...scores));
  });
});

describe("in words", () => {
  it("says when a place is best, and why not at other times", () => {
    const samui = { ...place("Thailand"), cities: [{ label: "Koh Samui", codes: ["USM"] }] };
    expect(seasonWords("beach", samui)).toBe("Koh Samui is best from Feb to Apr. Oct to Dec is the wettest time.");
    expect(seasonWords("foliage", place("Japan", "Tokyo"))).toBe("Leaves in Tokyo usually peak around 28 Nov.");
    expect(seasonWords("skiing", place("Korea", "Seoul"))).toBe("Skiing near Seoul is best from Dec to Mar.");
    expect(seasonWords("hiking", place("Nepal", "Kathmandu"))).toBe("Hiking in Nepal is best in Oct and Nov.");
  });

  it("names only the cities it has data for", () => {
    expect(seasonWords("foliage", place("China", "Shanghai", "Beijing"))).toBe("Leaves in Beijing usually peak around 31 Oct.");
  });

  it("says why there's nothing to suggest", () => {
    expect(noSeason("foliage", place("Taiwan", "Taipei"))).toBe("No season data for foliage in Taipei yet. Pick your months.");
    expect(noSeason("beach", place("New Zealand", "Queenstown"))).toBe("It's never really beach weather in Queenstown. Pick your months.");
  });
});

describe("several goals", () => {
  const both = (alsoFor: Activity[], activity: Activity, airports: string[]) => ({ ...trip(activity, airports), alsoFor });
  const at = (t: Parameters<typeof seasonFit>[0], landing?: string[]) => seasonFit(t, "2027-11-24", "2027-11-30", landing);

  it("averages them, whichever comes first", () => {
    const foliage = at(trip("foliage", TOKYO)).season, food = at(trip("food", TOKYO)).season;
    expect(at(both(["food"], "foliage", TOKYO)).season).toBeCloseTo((foliage + food) / 2, 1);
    expect(at(both(["foliage"], "food", TOKYO)).season).toBe(at(both(["food"], "foliage", TOKYO)).season);
  });

  it("gives the first two reasons", () => {
    const why = (activity: Activity) => at(trip(activity, TOKYO)).seasonWhy;
    expect(at(both(["food", "skiing"], "foliage", TOKYO)).seasonWhy).toBe(`${why("foliage")} · ${why("food")}`);
  });

  it("leaves out a goal with no season there", () => {
    expect(at(both(["beach"], "food", ["KEF"])).season).toBe(at(trip("food", ["KEF"])).season);
    expect(monthScores(["hiking", "beach"], ["KEF"])).toEqual(monthScores("hiking", ["KEF"]));
  });

  it("uses the landing airport for each goal that has a season there", () => {
    const t = both(["food"], "foliage", [...TOKYO, "CTS"]);
    expect(at(t, ["HND"]).season).toBe(at(both(["food"], "foliage", TOKYO)).season);
  });

  it("says when they're best together, and which goal that doesn't suit", () => {
    const tokyo = place("Japan", "Tokyo"), taipei = place("Taiwan", "Taipei");
    expect(seasonWords(["foliage", "food"], tokyo)).toBe("For foliage and food, Tokyo is best in Nov and Dec.");
    expect(seasonWords(["skiing", "beach"], tokyo)).toMatch(/^For skiing, Tokyo is best .+ That's out of season for beaches\.$/);
    expect(seasonWords(["food", "foliage"], taipei)).toMatch(/ There's no season for foliage there\.$/);
    expect(noSeason(["foliage", "skiing"], taipei)).toBe("There's no best season for foliage or skiing in Taipei. Pick your months.");
  });
});
