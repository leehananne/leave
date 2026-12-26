import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/domain";
import { buildTrips } from "@/lib/data/fixtures";
import { isUnread, cheaperNow, updatesFor, type FareCheck, type HistoryRow } from "./updates";

const NOW = new Date("2026-12-20T04:00:00Z");
const trip = { ...buildTrips(NOW).find((t) => t.id === "japan")!, fetchedAt: "2026-12-17T01:00:00Z", people: [], seats: undefined };

/** A check on a day of December, with the price of each window it found. */
const check = (day: number, over: Partial<FareCheck> = {}): FareCheck => ({
  id: `c${day}`, trip_id: "japan", status: "done", search_key: "k", finished_at: `2026-12-${day}T01:00:00Z`, error: null, ...over,
});
const A = ["2027-11-05", "2027-11-11"], B = ["2027-11-19", "2027-11-25"];
const fare = (day: number, [depart, ret]: string[], price: number): HistoryRow => ({
  refresh_id: `c${day}`, trip_id: "japan", stage: "detail", depart, ret, fetched_at: `2026-12-${day}T01:00:00Z`, price_sgd: price,
  marketing_carriers: ["SQ"], operating_carriers: ["SQ"], stops: 0, via: null, duration_min: 420, price_level: "typical",
  depart_time: "09:00", price_history: null, segments: null,
});
const updates = (checks: FareCheck[], fares: HistoryRow[], t = trip) => updatesFor([t], checks, fares, DEFAULT_SETTINGS, [], NOW);

describe("updates from fare checks", () => {
  it("reports a fall of 5% or more, and nothing smaller", () => {
    const [u, ...rest] = updates([check(15), check(16)], [fare(15, A, 1000), fare(16, A, 950)]);
    expect(rest).toEqual([]);
    expect(u).toMatchObject({ id: "c16", kind: "price-drop", title: "Japan is S$50 cheaper", tripId: "japan" });
    expect(cheaperNow({ id: "japan", fetchedAt: u.at }, [u])).toBe(50);
    expect(cheaperNow({ id: "japan", fetchedAt: "2026-12-23T01:00:00Z" }, [u])).toBeUndefined(); // a later check found no drop
    expect(u.body).toContain("Compared with the last check.");
    expect(u.body).toContain("No.1, Fri 5 – Thu 11 Nov: S$950");
    expect(updates([check(15), check(16)], [fare(15, A, 1000), fare(16, A, 951)])).toEqual([]);
    expect(updates([check(15), check(16)], [fare(15, A, 1000), fare(16, A, 1200)])).toEqual([]);
  });

  it("reports a new No.1 rather than the drop that caused it", () => {
    const us = updates([check(15), check(16)], [fare(15, A, 900), fare(15, B, 1500), fare(16, A, 900), fare(16, B, 400)]);
    expect(us).toHaveLength(1);
    expect(us[0]).toMatchObject({ kind: "new-leader", title: "New No.1 for Japan" });
    expect(us[0].body).toMatch(/Fri 19 – Thu 25 Nov: S\$400.*It was Fri 5 – Thu 11 Nov\./);
  });

  it("says when prices first come in after a check that found none", () => {
    expect(updates([check(15), check(16)], [fare(16, A, 900)])).toMatchObject([{ kind: "first-prices", title: "Prices are in for Japan" }]);
    expect(updates([check(16)], [fare(16, A, 900)])).toEqual([]);
  });

  it("doesn't compare across an edited trip", () => {
    expect(updates([check(15), check(16, { search_key: "other" })], [fare(15, A, 1000), fare(16, A, 500)])).toEqual([]);
  });

  it("compares with the last good check, over a failed one", () => {
    const us = updates([check(15), check(16, { status: "failed", error: "Timed out" }), check(17)], [fare(15, A, 1000), fare(17, A, 800)]);
    expect(us).toMatchObject([{ id: "c17", kind: "price-drop" }]);
  });

  it("shows one failure for a run of them, dated from the first", () => {
    const us = updates([check(15), check(16, { status: "failed", error: "First" }), check(17, { status: "failed", error: "Google Flights didn't answer" })], [fare(15, A, 1000)]);
    expect(us).toHaveLength(1);
    expect(us[0]).toMatchObject({ id: "c16", kind: "failed", at: "2026-12-16T01:00:00Z", title: "Couldn't check Japan prices" });
    expect(us[0].body).toBe("Google Flights didn't answer. Prices are from 3 d ago.");
  });

  it("doesn't mind what order the rows come in, and puts the newest update first", () => {
    const checks = [check(15), check(16), check(17)], fares = [fare(15, A, 1000), fare(16, A, 900), fare(17, A, 800)];
    expect(updates(checks, fares).map((u) => u.id)).toEqual(["c17", "c16"]);
    expect(updates([...checks].reverse(), [...fares].reverse())).toEqual(updates(checks, fares));
  });

  it("keeps a paused trip's updates and drops a booked one's", () => {
    const checks = [check(15), check(16)], fares = [fare(15, A, 1000), fare(16, A, 900)];
    expect(updates(checks, fares, { ...trip, status: "paused" })).toHaveLength(1);
    expect(updates(checks, fares, { ...trip, status: "booked" })).toEqual([]);
  });

  it("is unread when it came in after the last look, whatever the time format", () => {
    const [u] = updates([check(15), check(16)], [fare(15, A, 1000), fare(16, A, 900)]);
    expect(isUnread(u, null)).toBe(true);
    expect(isUnread(u, "2026-12-16T09:30:00+08:00")).toBe(false);
    expect(isUnread(u, "2026-12-16T00:59:00+00:00")).toBe(true);
  });
});
