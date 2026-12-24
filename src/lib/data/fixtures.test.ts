import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, itineraryAllowed, rank } from "@/lib/domain";
import { buildTrips, SAMPLE_AIRLINES } from "./fixtures";

/** Golden test: fixed snapshots → fixed top 3 (ranking-algorithm.md §9). */
describe("seeded Japan trip", () => {
  const japan = buildTrips(new Date("2026-12-01T00:00:00Z")).find((t) => t.id === "japan")!;

  it("ranks the three windows the screens show", () => {
    const { top } = rank(japan.priced, DEFAULT_SETTINGS);
    expect(top.map((w) => `${w.depart}/${w.ret}`)).toEqual(["2027-11-26/2027-12-02", "2027-11-19/2027-11-23", "2027-12-10/2027-12-16"]);
    expect(top.map((w) => w.leave.leaveDays)).toEqual([4, 2, 4]);
    expect(top[0].archetypes).toEqual(["best", "season"]);
    expect(top[1].archetypes).toEqual(["leave", "value"]);
    expect(top[2].archetypes).toEqual(["cheapest"]);
  });

  it("keeps the overlapping Sat 27 Nov – Wed 1 Dec window out of the top 3", () => {
    const { top, survivors } = rank(japan.priced, DEFAULT_SETTINGS);
    expect(survivors.some((w) => w.depart === "2027-11-27")).toBe(true);
    expect(top.some((w) => w.depart === "2027-11-27")).toBe(false);
  });

  it("a 3-day leave cap promotes the 2- and 3-leave windows (the chat example)", () => {
    const capped = japan.priced.filter((w) => rank([w], DEFAULT_SETTINGS).all[0].leave.leaveDays <= 3);
    const { top } = rank(capped, DEFAULT_SETTINGS);
    expect(top[0].depart).toBe("2027-11-19");
    expect(top.map((w) => w.depart)).toContain("2027-11-27");
  });

  it("only uses allowlisted carriers", () => {
    const segs = japan.priced.map((w) => [{ from: "SIN", to: "HND", marketing: w.carrier, operating: w.operatingCarrier ?? w.carrier, departs: "", arrives: "" }]);
    expect(segs.every((s) => itineraryAllowed(s, SAMPLE_AIRLINES))).toBe(true);
  });
});
