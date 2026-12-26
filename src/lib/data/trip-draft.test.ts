import { describe, expect, it } from "vitest";
import { SAMPLE_PEOPLE } from "./fixtures";
import { addDays, enumerateWindows } from "@/lib/domain";
import { SALE_HORIZON_DAYS } from "@/lib/fares/serpapi";
import { placeFor } from "./place-search";
import { airportsFor, findPlace, PLACES } from "./places";
import { draftTrip, monthsHint, monthsLabel, searchSpan, seasonHint, type TripInput } from "./trip-draft";
import { fromRow, toRow, type TripRow } from "@/lib/supabase/trips-db";

const TODAY = "2026-12-16";
const base: TripInput = { dest: "Japan", picked: ["Tokyo", "Osaka"], activity: "foliage", when: "best", months: [], min: 5, max: 8 };

describe("places", () => {
  it("finds countries, aliases, cities and airport codes, ignoring case and accents", () => {
    expect(findPlace("japan")).toMatchObject({ name: "Japan", preselect: ["Tokyo", "Osaka"] });
    expect(findPlace(" South  Korea ")?.place.countryCode).toBe("KR");
    expect(findPlace("viet nam")?.place.countryCode).toBe("VN");
    expect(findPlace("Bali")).toMatchObject({ name: "Bali", preselect: ["Bali"], place: { countryCode: "ID" } });
    expect(findPlace("male")?.place.countryCode).toBe("MV");
    expect(findPlace("cts")).toMatchObject({ name: "Sapporo" });
    expect(findPlace("Atlantis")).toBeUndefined();
    expect(findPlace("  ")).toBeUndefined();
  });

  it("maps picked cities to airports", () => {
    const jp = findPlace("Japan")!.place;
    expect(airportsFor(jp, ["Osaka", "Tokyo"])).toEqual(["HND", "NRT", "KIX"]);
  });

  it("has unique, well-formed airport codes", () => {
    const codes = PLACES.flatMap((p) => p.cities.flatMap((c) => c.codes));
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(c).toMatch(/^[A-Z]{3}$/);
    for (const p of PLACES) expect(p.countryCode).toMatch(/^[A-Z]{2}$/);
  });
});

describe("searchSpan", () => {
  it("keeps a season that's under way when the next one isn't on sale yet, from two days out", () => {
    // Today is 16 Dec 2026: Dec–Feb is under way; Dec 2027 is past the sale horizon.
    expect(searchSpan([12, 1, 2], 8, TODAY)).toEqual({ earliest: "2026-12-18", lastDepart: "2027-02-28", latest: "2027-03-07", months: [12, 1, 2] });
  });

  it("skips the tail of a season for the next one when that has more days on sale", () => {
    // Oct–Dec on 16 Dec: 14 days left this year vs 1 Oct–11 Nov 2027 on sale.
    expect(searchSpan([10, 11, 12], 8, TODAY)).toMatchObject({ earliest: "2027-10-01", lastDepart: "2027-11-11", latest: "2028-01-07", months: [10, 11, 12] });
  });

  it("orders seasons from today and allows a gap between them", () => {
    expect(searchSpan([10, 2], 5, TODAY)).toMatchObject({ earliest: "2027-02-01", lastDepart: "2027-10-31", months: [2, 10] });
    expect(searchSpan([2, 12], 5, TODAY)).toMatchObject({ earliest: "2026-12-18", lastDepart: "2027-02-28", months: [12, 2] });
  });

  it("keeps the whole season when only its start is on sale", () => {
    const horizon = addDays(TODAY, SALE_HORIZON_DAYS); // 2027-11-11
    expect(searchSpan([11], 7, TODAY)).toEqual({ earliest: "2027-11-01", lastDepart: horizon, latest: "2027-12-06", months: [11] });
  });

  it("means the next one when under a week is left, even before it's on sale", () => {
    expect(searchSpan([11], 7, "2026-11-20")).toMatchObject({ earliest: "2026-11-22" }); // 9 days left: this November still counts
    for (const today of ["2026-12-25", "2026-12-30"]) {
      const span = searchSpan([12], 5, today)!;
      expect(span).toMatchObject({ earliest: "2027-12-01", latest: "2028-01-04", months: [12] });
      expect(span.lastDepart < span.earliest).toBe(true); // nothing on sale yet
    }
    expect(monthsHint([12], 5, "2026-12-25", [])).toBe("Dec 2027 isn't on sale yet. Prices start around 5 Jan.");
    expect(monthsHint([12, 1], 5, "2026-12-25", [])).toBeUndefined();
    expect(searchSpan([12, 6], 5, "2026-12-25")).toMatchObject({ earliest: "2027-06-01", latest: "2028-01-04", months: [6, 12] });
    expect(searchSpan([12, 1], 5, "2026-12-25")).toMatchObject({ earliest: "2026-12-27", months: [12, 1] }); // January is ahead
  });
});

describe("monthsLabel", () => {
  it("joins runs and lists gaps", () => {
    expect(monthsLabel([10, 11, 12])).toBe("Oct–Dec");
    expect(monthsLabel([12, 1, 2])).toBe("Dec–Feb");
    expect(monthsLabel([2, 10])).toBe("Feb, Oct");
    expect(monthsLabel([10, 11])).toBe("Oct, Nov");
  });
});

describe("draftTrip", () => {
  it("turns the form into a trip", () => {
    const r = draftTrip(base, TODAY);
    expect(r).toEqual({
      ok: true,
      draft: {
        name: "Japan", countryCode: "JP", localName: "日本", airports: ["HND", "NRT", "KIX"], activity: "foliage",
        lengths: [5, 6, 7, 8], earliest: "2026-12-18", latest: "2027-01-07", months: [11, 12],
      },
    });
  });

  it("names a city trip after the city", () => {
    const r = draftTrip({ ...base, dest: "Seoul", picked: ["Seoul"], activity: "food", when: "months", months: [3, 4] }, TODAY);
    expect(r.ok && r.draft).toMatchObject({ name: "Seoul", countryCode: "KR", airports: ["ICN"], months: [3, 4], earliest: "2027-03-01" });
  });

  it("says what's missing", () => {
    expect(draftTrip({ ...base, dest: "" }, TODAY)).toMatchObject({ ok: false, field: "dest" });
    expect(draftTrip({ ...base, dest: "Atlantis" }, TODAY)).toMatchObject({ ok: false, field: "dest", error: expect.stringContaining("Atlantis") });
    expect(draftTrip({ ...base, picked: [] }, TODAY)).toMatchObject({ ok: false, field: "airports" });
    expect(draftTrip({ ...base, when: "months", months: [] }, TODAY)).toMatchObject({ ok: false, field: "months" });
    expect(draftTrip({ ...base, min: 9, max: 8 }, TODAY)).toMatchObject({ ok: false, field: "length" });
    expect(draftTrip({ ...base, max: 30 }, TODAY)).toMatchObject({ ok: false, field: "length" });
  });

  it("asks for months where there's no season data instead of guessing", () => {
    const r = draftTrip({ ...base, dest: "Taiwan", picked: ["Taipei"] }, TODAY);
    expect(r).toMatchObject({ ok: false, field: "months", error: "No season data for foliage in Taipei yet. Pick your months." });
    expect(seasonHint("Taiwan", "foliage", 8, TODAY)).toBeUndefined();
  });

  it("says when a place is at its best, and what of that is on sale", () => {
    expect(seasonHint("Japan", "foliage", 8, TODAY)).toBe(
      "Leaves in Tokyo and Osaka usually peak between 28 Nov and 10 Dec. Searches departures in Nov, Dec 2026.");
    expect(seasonHint("Japan", "foliage", 8, "2026-12-24")).toBe(
      "Leaves in Tokyo and Osaka usually peak between 28 Nov and 10 Dec. Flights are on sale up to 19 Nov so far.");
    expect(seasonHint("Queenstown", "foliage", 8, TODAY)).toBe(
      "Leaves in Queenstown usually peak around 25 Apr. Searches departures in Apr, May 2027.");
    expect(seasonHint("Hong Kong", "city", 5, TODAY)).toMatch(/^Hong Kong is best from Nov to Feb\. Jun to Aug is the wettest time\./);
  });

  it("keeps given dates that aren't on sale yet", () => {
    const r = draftTrip({ ...base, when: "dates", dates: { from: "2027-11-01", to: "2027-12-20" } }, TODAY);
    expect(r.ok && r.draft).toMatchObject({ earliest: "2027-11-01", latest: "2027-12-20", months: [11, 12] });
    expect(draftTrip({ ...base, when: "dates", dates: { from: "2027-12-01", to: "2027-12-20" } }, TODAY)).toMatchObject({ ok: false, error: expect.stringContaining("too far ahead") });
  });

  it("produces windows that only leave in the picked months", () => {
    const r = draftTrip({ ...base, when: "months", months: [2, 10] }, TODAY);
    if (!r.ok) throw new Error(r.error);
    const ws = enumerateWindows(r.draft.earliest, r.draft.latest, r.draft.lengths, r.draft.months);
    expect(ws.length).toBeGreaterThan(0);
    expect(new Set(ws.map((w) => w.depart.slice(5, 7)))).toEqual(new Set(["02", "10"]));
    expect(ws.every((w) => w.ret <= r.draft.latest)).toBe(true);
  });
});

describe("trip rows", () => {
  it("round-trips a draft through the database shape", () => {
    const r = draftTrip(base, TODAY);
    if (!r.ok) throw new Error(r.error);
    const row: TripRow = {
      ...toRow(r.draft, { origin: "SIN", maxStops: 1 }),
      id: "t1", hue: null, cabin: "economy", max_leave: "4.5", status: "paused", country_code: "JP",
      fetched_at: null, refresh_error: null, no_fares_reason: null, airline_ideas: null, widened_stops: null, created_at: "2026-12-16T00:00:00Z", local_name: "日本",
      people: ["mum", "kai"], adults: 2, children: 1, infants_seat: 0, infants_lap: 0, school_holidays: true, mild_months: false, booking: null,
      length_days: [8, 5, 6, 7],
    };
    expect(fromRow(row)).toEqual({
      id: "t1", name: "Japan", countryCode: "JP", localName: "日本", origin: "SIN", airports: ["HND", "NRT", "KIX"], activity: "foliage",
      hue: undefined, lengths: [5, 6, 7, 8], earliest: "2026-12-18", latest: "2027-01-07", months: [11, 12],
      cabin: "economy", maxStops: 1, maxLeave: 4.5, status: "paused", fetchedAt: undefined, refreshError: undefined,
      noFaresReason: undefined, priced: [],
      people: ["mum", "kai"], seats: { adults: 2, children: 1, infantsSeat: 0, infantsLap: 0 }, schoolHolidays: true, mildMonths: false,
    });
  });

  it("keeps every goal, and clears the others when an edit drops them", () => {
    const row = (alsoFor?: TripInput["alsoFor"]) => {
      const r = draftTrip({ ...base, alsoFor }, TODAY);
      if (!r.ok) throw new Error(r.error);
      return { ...toRow(r.draft, { origin: "SIN", maxStops: 1 }), country_code: "JP", people: [] as string[] } as TripRow;
    };
    expect(row(["food"])).toMatchObject({ activity: "foliage", also_for: ["food"] });
    expect(fromRow(row(["food"])).alsoFor).toEqual(["food"]);
    expect(row().also_for).toEqual([]);
    expect(fromRow(row()).alsoFor).toBeUndefined();
  });

  it("reads what was booked", () => {
    const r = draftTrip(base, TODAY);
    if (!r.ok) throw new Error(r.error);
    const booking = { depart: "2027-11-19", ret: "2027-11-25", destinationCode: "HND", paid: 1180 };
    const row = { ...toRow(r.draft, { origin: "SIN", maxStops: 1 }), status: "booked", booking, country_code: "JP" } as TripRow;
    expect(fromRow({ ...row, people: [] })).toMatchObject({ status: "booked", booking });
  });

  it("never sends an owner", () => {
    const r = draftTrip(base, TODAY);
    if (!r.ok) throw new Error(r.error);
    expect(toRow(r.draft, { origin: "SIN", maxStops: 1 })).not.toHaveProperty("owner");
  });
});

describe("who's going", () => {
  const [mum, , kai] = SAMPLE_PEOPLE;
  const months = { ...base, when: "months" as const };

  it("saves only who's going, and leaves them alone when the draft doesn't say", () => {
    const r = draftTrip({ ...base, people: [mum] }, TODAY);
    if (!r.ok) throw new Error(r.error);
    const row = toRow(r.draft, { origin: "SIN", maxStops: 1 });
    expect(row).toMatchObject({ people: ["mum"] });
    for (const worked of ["adults", "children", "school_holidays"]) expect(row).not.toHaveProperty(worked);
    const alone = draftTrip(base, TODAY);
    if (!alone.ok) throw new Error(alone.error);
    expect(toRow(alone.draft, { origin: "SIN", maxStops: 1 })).not.toHaveProperty("people");
  });

  it("needs school holidays in the dates when a child is going", () => {
    expect(draftTrip({ ...months, months: [6], people: [kai] }, TODAY).ok).toBe(true);
    expect(draftTrip({ ...months, months: [4], people: [kai] }, TODAY)).toMatchObject({ ok: false, field: "months", error: expect.stringContaining("No school holidays fit in Apr") });
    expect(draftTrip({ ...months, months: [4], people: [{ ...kai, schoolHolidays: false }] }, TODAY).ok).toBe(true);
  });

  it("stops at nine people", () => {
    expect(draftTrip({ ...base, people: Array.from({ length: 9 }, (_, i) => ({ ...mum, id: `p${i}` })) }, TODAY)).toMatchObject({ ok: false, error: expect.stringContaining("up to 9 people") });
  });
});

describe("trips from the chat", () => {
  it("can be edited in the form even when the place isn't in the list", () => {
    const { place, name } = placeFor({ countryCode: "PT", codes: ["LIS"], name: "Lisbon" });
    const r = draftTrip({ ...base, dest: name, place, picked: place.cities.map((c) => c.label), when: "months", months: [4] }, TODAY);
    expect(r).toMatchObject({ ok: true, draft: { name: "Lisbon", countryCode: "PT", airports: ["LIS"], months: [4] } });
    // Without the saved place, the form still can't look it up.
    expect(draftTrip({ ...base, dest: "Lisbon" }, TODAY)).toMatchObject({ ok: false, field: "dest" });
  });

  it("save the cabin, stops and leave cap they set, and leave the columns alone when they don't", () => {
    const r = draftTrip(base, TODAY);
    if (!r.ok) throw new Error(r.error);
    const defaults = { origin: "SIN", maxStops: 1 };
    expect(toRow({ ...r.draft, cabin: "business", maxStops: 0, maxLeave: 0 }, defaults)).toMatchObject({ cabin: "business", max_stops: 0, max_leave: 0 });
    const row = toRow(r.draft, defaults);
    expect(row.max_stops).toBe(1);
    expect(row).not.toHaveProperty("cabin");
    expect(row).not.toHaveProperty("max_leave");
  });
});
