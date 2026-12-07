import { describe, expect, it } from "vitest";
import {
  DEFAULT_LEAVE_RULES,
  balanceOn,
  countLeave,
  expiryDate,
  leaveBalances,
  leaveYearOf,
  leftBefore,
  setDaysLeftNow,
  spendsOf,
  yearBalance,
  yearBounds,
  type LeaveRules,
  type Spend,
} from ".";

const rules = (r: Partial<LeaveRules> = {}): LeaveRules => ({ ...DEFAULT_LEAVE_RULES, ...r });
const trip = (date: string, days: number): Spend => ({ date, days });

describe("leave year", () => {
  it("is labelled by the calendar year it starts in", () => {
    expect(leaveYearOf("2027-03-15", 1)).toBe(2027);
    expect(leaveYearOf("2027-03-15", 4)).toBe(2026);
    expect(leaveYearOf("2027-04-01", 4)).toBe(2027);
  });

  it("runs from the 1st of the start month to the day before the next one", () => {
    expect(yearBounds(2027, 1)).toEqual({ start: "2027-01-01", end: "2027-12-31" });
    expect(yearBounds(2026, 4)).toEqual({ start: "2026-04-01", end: "2027-03-31" });
  });

  it("puts the expiry date on or after the year's start", () => {
    expect(expiryDate(2027, 1, "03-31")).toBe("2027-03-31");
    expect(expiryDate(2026, 4, "03-31")).toBe("2027-03-31");
    expect(expiryDate(2026, 4, "06-30")).toBe("2026-06-30");
  });
});

describe("one year's balance", () => {
  it("subtracts taken days and booked trips from the entitlement", () => {
    const b = yearBalance(2027, rules(), { taken: 2, adjustment: 0 }, [trip("2027-05-18", 3)]);
    expect(b.total).toBe(18);
    expect(b.booked).toBe(3);
    expect(b.left).toBe(13);
  });

  it("reports watched trips as 'would use' without subtracting them", () => {
    const b = yearBalance(2027, rules(), undefined, [trip("2027-05-18", 3)], [trip("2027-11-20", 4)]);
    expect(b.left).toBe(15);
    expect(b.wouldUse).toBe(4);
    expect(b.leftIfAll).toBe(11);
  });

  it("only counts spends inside the leave year", () => {
    const b = yearBalance(2027, rules(), undefined, [trip("2026-12-28", 1), trip("2028-01-03", 1), trip("2027-06-01", 1)]);
    expect(b.booked).toBe(1);
  });

  it("doesn't count booked trips that leave before the HR balance date twice", () => {
    const entry = { taken: 5, adjustment: 0, asOf: "2027-06-01" };
    const b = yearBalance(2027, rules(), entry, [trip("2027-05-18", 3), trip("2027-08-10", 2)]);
    expect(b.booked).toBe(2);
    expect(b.left).toBe(11);
  });

  it("keeps half days", () => {
    const b = yearBalance(2027, rules(), { taken: 1.5, adjustment: 0 }, [trip("2027-05-18", 0.5)]);
    expect(b.left).toBe(16);
  });

  it("can go negative, and warns below the reserve", () => {
    const b = yearBalance(2027, rules({ reserve: 3 }), { taken: 16, adjustment: 0 }, [trip("2027-05-18", 4)]);
    expect(b.left).toBe(-2);
    expect(b.belowReserve).toBe(true);
    expect(yearBalance(2027, rules({ reserve: 3 }), undefined, []).belowReserve).toBe(false);
  });
});

describe("carry-over", () => {
  it("carries everything when uncapped and never expires", () => {
    const [y26, y27] = leaveBalances([2026, 2027], rules({ carryCap: null }), { 2026: { taken: 13, adjustment: 0 } }, []);
    expect(y26.left).toBe(5);
    expect(y27.carriedIn).toBe(5);
    expect(y27.total).toBe(23);
    expect(y27.lapsesOn).toBeUndefined();
  });

  it("caps the carry", () => {
    const [, y27] = leaveBalances([2026, 2027], rules({ carryCap: 3 }), { 2026: { taken: 10, adjustment: 0 } }, []);
    expect(y27.carriedIn).toBe(3);
  });

  it("carries nothing by default, and nothing from an overdrawn year", () => {
    expect(leaveBalances([2026, 2027], rules(), {}, [])[1].carriedIn).toBe(0);
    const over = leaveBalances([2026, 2027], rules({ carryCap: null }), { 2026: { taken: 20, adjustment: 0 } }, []);
    expect(over[1].carriedIn).toBe(0);
  });

  it("doesn't assume a year nobody described went unused", () => {
    const r = rules({ carryCap: null });
    expect(leaveBalances([2026, 2027], r, {}, [])[1].carriedIn).toBe(0);
    expect(leftBefore(2027, r, {}, [])).toBeUndefined();
  });

  it("chains carry through years after the last one described", () => {
    const r = rules({ carryCap: null });
    const entries = { 2025: { taken: 15, adjustment: 0 } };
    const [y27] = leaveBalances([2027], r, entries, [trip("2026-06-01", 10)]);
    expect(y27.carriedIn).toBe(11); // 2025: 3 left → 2026: 21 − 10 = 11
    expect(leftBefore(2027, r, entries, [trip("2026-06-01", 10)])).toBe(11);
  });

  it("lets a year override the carry it was given", () => {
    const [, y27] = leaveBalances([2026, 2027], rules({ carryCap: null }), { 2027: { carriedIn: 7, taken: 0, adjustment: 0 } }, []);
    expect(y27.carriedIn).toBe(7);
  });

  it("uses carried days first and lapses the rest at the expiry date", () => {
    const r = rules({ carryCap: null, carryExpiry: "03-31" });
    const b = yearBalance(2027, r, { carriedIn: 5, taken: 0, adjustment: 0 }, [trip("2027-02-10", 3)]);
    expect(b.lapsesOn).toBe("2027-03-31");
    expect(b.lapsing).toBe(2);
    expect(b.left).toBe(18);
  });

  it("draws taken days from the carried pool first", () => {
    const r = rules({ carryCap: null, carryExpiry: "03-31" });
    const b = yearBalance(2027, r, { carriedIn: 5, taken: 6, adjustment: 0 }, []);
    expect(b.lapsing).toBe(0);
    expect(b.left).toBe(17);
  });

  it("charges a trip after the expiry date to this year's days", () => {
    const r = rules({ carryCap: null, carryExpiry: "03-31" });
    const b = yearBalance(2027, r, { carriedIn: 5, taken: 0, adjustment: 0 }, [trip("2027-05-10", 3)]);
    expect(b.lapsing).toBe(5);
    expect(b.left).toBe(15);
  });
});

describe("days left right now", () => {
  it("sets the adjustment so today's balance matches the HR system", () => {
    const r = rules({ carryCap: null });
    const entry = setDaysLeftNow(2027, 9.5, "2027-06-01", r, { taken: 4, adjustment: 0 }, 3);
    expect(entry.asOf).toBe("2027-06-01");
    expect(entry.adjustment).toBe(-7.5);
    expect(balanceOn(2027, "2027-06-01", r, entry, 3)).toBe(9.5);
  });

  it("then takes off only trips leaving from that date on", () => {
    const r = rules();
    const entry = setDaysLeftNow(2027, 10, "2027-06-01", r, undefined);
    const b = yearBalance(2027, r, entry, [trip("2027-05-18", 3), trip("2027-07-06", 2)]);
    expect(b.left).toBe(8);
  });

  it("accounts for carried days that have already lapsed", () => {
    const r = rules({ carryCap: null, carryExpiry: "03-31" });
    const entry = setDaysLeftNow(2027, 12, "2027-06-01", r, { carriedIn: 5, taken: 0, adjustment: 0 });
    expect(balanceOn(2027, "2027-06-01", r, entry)).toBe(12);
    expect(yearBalance(2027, r, entry, []).left).toBe(12);
  });
});

describe("spends from a trip", () => {
  it("charges each leave day to its own date, so New Year trips split across years", () => {
    const spends = spendsOf(countLeave("2026-12-29", "2027-01-05"), "Seoul");
    const [y26, y27] = leaveBalances([2026, 2027], rules(), {}, spends);
    expect(y26.booked).toBe(3); // Tue 29, Wed 30, Thu 31 Dec
    expect(y27.booked).toBe(2); // Mon 4, Tue 5 Jan; Fri 1 Jan is New Year's Day
    expect(spends.every((s) => s.label === "Seoul")).toBe(true);
  });
});
