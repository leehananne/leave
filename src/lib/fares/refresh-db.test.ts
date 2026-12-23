import { describe, expect, it } from "vitest";
import { accountAllowance, pooledAllowance, searchKey, todaySG } from "./refresh-db";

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
