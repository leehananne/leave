import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS } from "@/lib/domain";
import { fromRow, type TripRow } from "@/lib/supabase/trips-db";
import { accountAllowance, checkDates, oneCheckAllowed, pooledAllowance, searchKey, todaySG } from "./refresh-db";

describe("search allowance", () => {
  it("shares one allowance between parallel runs", () => {
    const take = pooledAllowance(20);
    expect(take(8)).toBeNull();
    expect(take(8)).toBeNull();
    expect(take(8)).toMatch(/paused: 4 searches are left this month and this trip needs up to 8/);
  });

  it("asks the account before a run, and goes ahead if the account check itself fails", async () => {
    expect(await accountAllowance(async () => 100)(8)).toBeNull();
    expect(await accountAllowance(async () => 3)(8)).toMatch(/paused: 3 searches/);
    expect(await accountAllowance(async () => { throw new Error("down"); })(8)).toBeNull();
  });
});

describe("searchKey", () => {
  const t = { origin: "SIN", airports: ["HND", "NRT"], lengths: [6, 5], earliest: "2027-10-01", latest: "2027-11-11", months: [10, 11], maxStops: 1, cabin: "economy" as const };
  it("changes with what's searched, not with how lengths are ordered", () => {
    expect(searchKey(t)).toBe(searchKey({ ...t, lengths: [5, 6] }));
    expect(searchKey(t)).not.toBe(searchKey({ ...t, latest: "2027-11-12" }));
    expect(searchKey(t)).not.toBe(searchKey({ ...t, airports: ["HND"] }));
  });

  it("changes with who's flying, and stays the same for one person as before travellers", () => {
    const seats = { adults: 1, children: 0, infantsSeat: 0, infantsLap: 0 };
    expect(searchKey({ ...t, seats, schoolHolidays: false })).toBe(searchKey(t));
    expect(searchKey({ ...t, seats: { ...seats, adults: 2 } })).not.toBe(searchKey(t));
    expect(searchKey({ ...t, schoolHolidays: true })).not.toBe(searchKey(t));
  });
});

describe("todaySG", () => {
  it("is Singapore's date", () => {
    expect(todaySG(new Date("2026-12-16T15:59:00Z"))).toBe("2026-12-16");
    expect(todaySG(new Date("2026-12-16T16:00:00Z"))).toBe("2026-12-17");
  });
});

describe("checking one set of dates (D-035)", () => {
  const w = { depart: "2027-10-20", ret: "2027-10-25" };
  const row = {
    id: "t1", owner: "me", name: "Japan", country_code: "JP", activity: "foliage", also_for: [], destinations: ["HND"], length_days: [6], earliest: "2027-10-01", latest: "2027-11-11",
    people: [], adults: 1, children: 0, infants_seat: 0, infants_lap: 0, school_holidays: false, mild_months: false,
    months: [10, 11], cabin: "economy", max_stops: 1, origin: "SIN", status: "watching", fetched_at: "2026-12-16T00:00:00Z", last_refresh_id: "r1",
  };
  /** Just enough of a Supabase client: records every write, and answers reads with the trip and the saved window. */
  function fakeDb(trip: Record<string, unknown>) {
    const writes: { table: string; op: string; value?: unknown; where: Record<string, unknown> }[] = [];
    const from = (table: string) => {
      const where: Record<string, unknown> = {};
      const answer = { data: table === "windows" ? [{ id: "w1", depart: w.depart, return: w.ret }] : trip, error: null };
      const write = (op: string) => (value?: unknown) => (writes.push({ table, op, value, where }), q);
      const q = {
        select: () => q, returns: () => q, maybeSingle: () => q, eq: (k: string, v: unknown) => ((where[k] = v), q),
        insert: write("insert"), update: write("update"), upsert: write("upsert"), delete: write("delete"),
        then: (ok: (a: typeof answer) => unknown) => Promise.resolve(answer).then(ok),
      };
      return q;
    };
    return { sb: { from } as unknown as SupabaseClient, writes };
  }
  const flight = {
    ...w, priceSgd: 640, stops: 0, durationMin: 420, departTime: "20:35",
    segments: [{ from: "SIN", to: "HND", marketing: "NH", operating: "NH", departs: "2027-10-20T20:35", arrives: "2027-10-21T04:40" }],
  };
  const settings = { ...DEFAULT_SETTINGS, allowlist: ["NH"] };
  const trip = fromRow(row as unknown as TripRow);

  it("adds the price to the latest run, replacing an earlier check of the same dates", async () => {
    const { sb, writes } = fakeDb(row);
    expect(await checkDates(sb, trip, w, settings, [], { price: async () => [flight] })).toBe(true);
    const fares = writes.filter((x) => x.table === "fare_snapshots");
    expect(fares.map((x) => x.op)).toEqual(["delete", "insert"]);
    expect(fares[0].where).toEqual({ refresh_id: "r1", window_id: "w1", stage: "detail" });
    expect(fares[1].value).toMatchObject([{ refresh_id: "r1", window_id: "w1", stage: "detail", price_sgd: 640, operating_carriers: ["NH"] }]);
  });

  it("saves nothing when none of their airlines fly, or when the trip was edited meanwhile", async () => {
    const none = fakeDb(row);
    expect(await checkDates(none.sb, trip, w, settings, [], { price: async () => [] })).toBe(false);
    expect(none.writes).toEqual([]);
    const edited = fakeDb({ ...row, destinations: ["KIX"] });
    await expect(checkDates(edited.sb, trip, w, settings, [], { price: async () => [flight] })).rejects.toThrow(/trip changed/);
    expect(edited.writes).toEqual([]);
  });

  it("keeps the last searches of the month for new trips", async () => {
    expect(await oneCheckAllowed(async () => 100)).toBeNull();
    expect(await oneCheckAllowed(async () => 15)).toMatch(/kept for new trips/);
  });
});
