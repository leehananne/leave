import { describe, expect, it } from "vitest";
import { dateNear, DEFAULT_SETTINGS, leaveBalances, leaveCredits, leaveFor, nextSpecial, shiftMonths, specialIn, specialLeft, specialRange, type Settings, type SpecialLeave } from ".";

const birthday = (s: Partial<SpecialLeave> = {}): SpecialLeave =>
  ({ id: "b", name: "Birthday leave", kind: "special", date: "2027-03-14", days: 1, rule: "fortnight", yearly: true, ...s });
const settings = (...extraDaysOff: Settings["extraDaysOff"]): Settings => ({ ...DEFAULT_SETTINGS, extraDaysOff });

describe("when a special leave can be used", () => {
  it("works out the range for each rule", () => {
    const at = (rule: SpecialLeave["rule"]) => Object.values(specialRange("2027-03-14", rule));
    expect(at("day")).toEqual(["2027-03-14", "2027-03-14"]);
    expect(at("month")).toEqual(["2027-03-01", "2027-03-31"]);
    expect(at("week")).toEqual(["2027-03-07", "2027-03-21"]);
    expect(at("fortnight")).toEqual(["2027-02-28", "2027-03-28"]);
    expect(at("monthEither")).toEqual(["2027-02-14", "2027-04-14"]);
    expect(specialRange("2027-03-14", "dates", { from: "2027-03-01", to: "2027-06-30" })).toEqual({ from: "2027-03-01", to: "2027-06-30" });
  });

  it("stops at the end of a shorter month", () => {
    expect(shiftMonths("2027-03-31", -1)).toBe("2027-02-28");
    expect(specialRange("2027-12-31", "month")).toEqual({ from: "2027-12-01", to: "2027-12-31" });
    expect(specialIn(birthday({ date: "2028-02-29" }), 2029)?.date).toBe("2029-02-28");
  });

  it("comes round every year from its first, or once", () => {
    expect(specialIn(birthday(), 2026)).toBeUndefined();
    expect(specialIn(birthday(), 2028)).toMatchObject({ key: "b@2028", from: "2028-02-29", to: "2028-03-28" });
    expect(specialIn(birthday({ yearly: false }), 2028)).toBeUndefined();
    expect(specialIn(birthday({ rule: "dates", from: "2026-12-20", to: "2027-04-01" }), 2028)).toMatchObject({ from: "2027-12-20", to: "2028-04-01" });
  });

  it("shows this year's until its range is over, then the next", () => {
    expect(nextSpecial(birthday(), "2027-03-28").date).toBe("2027-03-14");
    expect(nextSpecial(birthday(), "2027-03-29").date).toBe("2028-03-14");
    expect(nextSpecial(birthday({ date: "1994-01-05" }), "2026-12-23").date).toBe("2027-01-05");
    expect(nextSpecial(birthday({ yearly: false }), "2028-01-01").date).toBe("2027-03-14");
  });
});

describe("a trip that uses special leave", () => {
  // Fri 5 to Wed 10 Mar 2027, leaving in the evening. Wed 10 is Hari Raya Puasa.
  const trip = { depart: "2027-03-05", ret: "2027-03-10", departTime: "19:20" };

  it("covers a leave day before annual leave does", () => {
    const r = leaveFor(trip, settings(birthday()));
    expect(r.leaveDays).toBe(1);
    expect(r.special).toEqual([{ key: "b@2027", name: "Birthday leave", days: 1 }]);
    expect(r.days.map((d) => d.kind)).toEqual(["free", "weekend", "weekend", "special", "leave", "holiday"]);
    expect(r.days[3]).toMatchObject({ cost: 0, holidayName: "Birthday leave" });
    expect(r.holidaysCovered).toEqual(["Hari Raya Puasa"]);
  });

  it("covers only days inside its range", () => {
    expect(leaveFor(trip, settings(birthday({ rule: "day" }))).leaveDays).toBe(2);
    const one = leaveFor(trip, settings(birthday({ rule: "dates", from: "2027-03-09", to: "2027-03-09", days: 5 })));
    expect(one.days.map((d) => d.kind)).toEqual(["free", "weekend", "weekend", "leave", "special", "holiday"]);
  });

  it("has nothing left once booked trips have used it, and comes back next year", () => {
    const used = { ...settings(birthday()), specialUsed: { "b@2027": 1 } };
    expect(leaveFor(trip, used)).toMatchObject({ leaveDays: 2, special: [] });
    expect(leaveFor({ depart: "2028-03-13", ret: "2028-03-14" }, used).leaveDays).toBe(1);
  });

  it("covers whole days before half days", () => {
    const eve = { id: "e", name: "Half day", kind: "fixed" as const, date: "2027-03-08", portion: 0.5 as const };
    const r = leaveFor(trip, settings(eve, birthday()));
    expect(r.leaveDays).toBe(0.5);
    expect(r.days[3]).toMatchObject({ kind: "leave", cost: 0.5 });
    expect(r.days[4].kind).toBe("special");
  });

  it("uses the one that ends soonest, so both get used", () => {
    const wide = birthday({ id: "w", name: "Family leave", rule: "monthEither" });
    const narrow = birthday({ id: "n", rule: "dates", from: "2027-03-08", to: "2027-03-08" });
    expect(leaveFor(trip, settings(wide, narrow)).special.map((u) => u.name)).toEqual(["Birthday leave", "Family leave"]);
  });

  it("never adds to the annual balance", () => {
    const s = settings(birthday());
    expect(leaveCredits(s)).toEqual([]);
    expect(leaveBalances([2027], s.leave, {}, [], [], leaveCredits(s))[0].total).toBe(18);
  });
});

describe("special leave on top of the balance", () => {
  const next = (s: Settings, today = "2026-12-23") => specialLeft(s, "2027-01-01", "2027-12-31", today);

  it("counts what booked trips haven't used, in the year of its date", () => {
    const s = settings(birthday({ days: 2 }));
    expect(next(s).map((x) => x.days)).toEqual([2]);
    expect(next({ ...s, specialUsed: { [nextSpecial(birthday(), "2027-01-01").key]: 1 } }).map((x) => x.days)).toEqual([1]);
    expect(next({ ...s, specialUsed: { [nextSpecial(birthday(), "2027-01-01").key]: 2 } })).toEqual([]);
  });

  it("is gone once its dates have passed", () => {
    expect(next(settings(birthday()), "2027-12-01")).toEqual([]);
  });
});

it("moves a birth date to the year of the dates chosen around it", () => {
  expect(dateNear("1990-03-14", "2027-02-28")).toBe("2027-03-14");
  expect(dateNear("1990-12-30", "2027-01-02")).toBe("2026-12-30");
  expect(dateNear("2027-03-14", "2027-03-01")).toBe("2027-03-14");
});
