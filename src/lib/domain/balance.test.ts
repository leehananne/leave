import { describe, expect, it } from "vitest";
import {
  DEFAULT_LEAVE_RULES,
  balanceLines,
  balanceOn,
  changeRules,
  countLeave,
  daysLeftOn,
  expiryDate,
  leaveBalances,
  leaveYearName,
  leaveYearOf,
  leftBefore,
  setDaysLeftNow,
  spendsOf,
  yearBalance,
  yearBounds,
  type BalanceLine,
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

describe("changing a rule", () => {
  const today = "2026-12-24";
  const typed16 = (r: LeaveRules) => ({ 2026: setDaysLeftNow(2026, 16, today, r, undefined) });

  it("carries 16 unused days into a 24-day year", () => {
    const r = rules({ entitlement: 24 });
    const next = changeRules({ carryCap: null }, today, r, typed16(r), []);
    const [y] = leaveBalances([2027], next.rules, next.entries, []);
    expect([y.carriedIn, y.total, y.left]).toEqual([16, 40, 40]);
  });

  it("carries the days shown as left, even if the person never typed them", () => {
    const next = changeRules({ carryCap: null }, today, rules({ entitlement: 24 }), {}, []);
    expect(daysLeftOn(today, next.rules, next.entries, [])).toBe(24);
    expect(leaveBalances([2027], next.rules, next.entries, [])[0].total).toBe(48);
  });

  it("keeps the days left they typed when days a year changes after it", () => {
    const next = changeRules({ entitlement: 24 }, today, rules({ carryCap: null }), typed16(rules({ carryCap: null })), []);
    expect(daysLeftOn(today, next.rules, next.entries, [])).toBe(16);
    expect(leaveBalances([2027], next.rules, next.entries, [])[0].total).toBe(40);
  });

  it("follows the rules when they haven't typed a balance", () => {
    const next = changeRules({ entitlement: 24 }, today, rules(), {}, []);
    expect(daysLeftOn(today, next.rules, next.entries, [])).toBe(24);
  });

  it("still takes a trip off once it's been, after a rule changes", () => {
    const r = rules({ carryCap: null });
    const entries = { 2026: setDaysLeftNow(2026, 16, "2026-12-01", r, undefined) };
    const booked = [trip("2026-12-10", 2), trip("2026-12-30", 1)];
    const next = changeRules({ entitlement: 24 }, today, r, entries, booked);
    expect(daysLeftOn(today, next.rules, next.entries, booked)).toBe(14);
    const [y26, y27] = leaveBalances([2026, 2027], next.rules, next.entries, booked);
    expect([y26.left, y27.carriedIn]).toEqual([13, 13]);
  });

  it("drops what an older version set for one year", () => {
    const next = changeRules({ entitlement: 24, carryCap: null }, today, rules(), { 2027: { entitlement: 10, carriedIn: 3, taken: 0, adjustment: 0 } }, []);
    expect(leaveBalances([2027], next.rules, next.entries, [])[0]).toMatchObject({ entitlement: 24, carriedIn: 24 });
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

describe("how it adds up", () => {
  const sum = (lines: BalanceLine[]) => lines.filter((l) => l.kind === "part").reduce((n, l) => n + l.days, 0);
  const total = (lines: BalanceLine[]) => lines.find((l) => l.kind === "total")!.days;
  const show = (lines: BalanceLine[]) => lines.map((l) => `${l.label} ${l.days}`);
  const today = "2026-12-01";
  const hk = [{ date: "2026-12-10", days: 1, label: "Hong Kong" }, { date: "2026-12-11", days: 1, label: "Hong Kong" }];

  it("starts this year from today's HR figure and says where the rest goes", () => {
    const r = rules({ carryCap: 1 });
    const entries = { 2026: setDaysLeftNow(2026, 4, today, r, undefined) };
    const [y, next] = leaveBalances([2026, 2027], r, entries, hk);
    const lines = balanceLines(y, { leftToday: 4, today, booked: hk, credits: [], next });
    expect(show(lines)).toEqual(["Left today 4", "Hong Kong, booked -2", "Left to use 2", "Carries into 2027 1", "Expires on 31 December 1"]);
    expect(sum(lines)).toBe(total(lines));
  });

  it("starts a year ahead from the entitlement, with days in lieu", () => {
    const r = rules({ carryCap: null });
    const entries = { 2026: setDaysLeftNow(2026, 4, today, r, undefined) };
    const credits = [{ year: 2027, days: 1, label: "Day in lieu" }];
    const booked = [...hk, trip("2027-05-03", 3)];
    const [, y] = leaveBalances([2026, 2027], r, entries, booked, [], credits);
    const lines = balanceLines(y, { today, booked, credits });
    expect(show(lines)).toEqual(["For the year 18", "Carried over 2", "Day in lieu 1", "Booked trips -3", "Left to use 18"]);
    expect(sum(lines)).toBe(total(lines));
  });

  it("doesn't add a Saturday holiday again when the HR figure already has it", () => {
    const r = rules({ carryCap: null });
    const credits = [{ year: 2026, days: 1, label: "Hari Raya Puasa (Saturday)", date: "2026-03-21" }];
    const typedAfter = { 2026: setDaysLeftNow(2026, 4, "2026-06-01", r, undefined) };
    const [after] = leaveBalances([2026], r, typedAfter, [], [], credits);
    expect(after.left).toBe(4);
    expect(show(balanceLines(after, { leftToday: 4, today: "2026-06-01", booked: [], credits }))).toEqual(["Left today 4", "Left to use 4"]);
    const typedBefore = { 2026: setDaysLeftNow(2026, 4, "2026-02-01", r, undefined) };
    const [before] = leaveBalances([2026], r, typedBefore, [], [], credits);
    expect(before.left).toBe(5);
  });

  it("still adds up when carried days lapse, in either year", () => {
    const r = rules({ carryCap: null, carryExpiry: "03-31" });
    const entries = { 2026: setDaysLeftNow(2026, 4, today, r, undefined) };
    const [, ahead] = leaveBalances([2026, 2027], r, entries, hk);
    const lines = balanceLines(ahead, { today, booked: hk, credits: [] });
    expect(show(lines)).toContain("Not used by 31 March -2");
    expect(sum(lines)).toBe(total(lines));

    const feb = "2027-02-01";
    const [now] = leaveBalances([2027], r, entries, hk);
    const left = balanceOn(2027, feb, r, { taken: 0, adjustment: 0 }, 2);
    expect(sum(balanceLines(now, { leftToday: left, today: feb, booked: hk, credits: [] }))).toBe(now.left);
  });

  it("names a leave year that starts mid-year by both years", () => {
    expect(leaveYearName(2027, 1)).toBe("2027");
    expect(leaveYearName(2026, 4)).toBe("2026/27");
    const [y, next] = leaveBalances([2026, 2027], rules({ yearStartMonth: 4 }), {}, []);
    expect(show(balanceLines(y, { today, booked: [], credits: [], next })).slice(-2)).toEqual(["Carries into 2027/28 0", "Expires on 31 March 18"]);
  });
});
