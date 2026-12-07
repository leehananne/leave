import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  countLeave,
  holidaysFor,
  leaveBalances,
  leaveCredits,
  leaveFor,
  leaveOptions,
  publishedYears,
  saturdayHolidays,
  setDaysLeftNow,
  balanceOn,
  suggestedExtraDays,
  userHolidayStatus,
  type ExtraDayOff,
  type Settings,
} from ".";

const settings = (s: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...s });
const fixed = (date: string, portion: 1 | 0.5, name = "Company day"): ExtraDayOff => ({ id: date, name, kind: "fixed", date, portion });

describe("Saturday holidays (D-006)", () => {
  it("finds the Saturday holidays in MOM's data", () => {
    expect(saturdayHolidays().map((h) => h.date)).toEqual(["2026-03-21", "2027-02-06", "2027-05-01", "2027-12-25"]);
  });

  it("pay: no change to leave", () => {
    const s = settings({ saturdayPolicy: "pay", inLieu: { "2027-05-01": "2027-05-03" } });
    expect(leaveFor({ depart: "2027-04-26", ret: "2027-05-04" }, s).leaveDays).toBe(7); // 7 weekdays; Labour Day is Sat 1 May
    expect(leaveCredits(s)).toEqual([]);
  });

  it("company: the weekday the employer names is free", () => {
    const s = settings({ saturdayPolicy: "company", inLieu: { "2027-05-01": "2027-05-03" } });
    const r = leaveFor({ depart: "2027-04-26", ret: "2027-05-04" }, s);
    expect(r.leaveDays).toBe(6);
    expect(r.days.find((d) => d.date === "2027-05-03")?.holidayName).toBe("Day in lieu");
  });

  it("choose: adds one day to the balance per Saturday holiday, in its leave year", () => {
    const s = settings({ saturdayPolicy: "choose" });
    const credits = leaveCredits(s);
    expect(credits.filter((c) => c.year === 2027)).toHaveLength(3);
    expect(credits.filter((c) => c.year === 2026)).toHaveLength(1);
    const [y27] = leaveBalances([2027], s.leave, {}, [], [], credits);
    expect(y27.extra).toBe(3);
    expect(y27.total).toBe(21);
  });
});

describe("extra days off from the employer", () => {
  it("a full fixed day is free; a half day costs half", () => {
    const s = settings({ extraDaysOff: [fixed("2027-12-24", 0.5, "Christmas Eve"), fixed("2027-12-23", 1)] });
    const r = leaveFor({ depart: "2027-12-20", ret: "2027-12-24" }, s); // Mon–Fri
    expect(r.leaveDays).toBe(3.5);
    expect(r.days.find((d) => d.date === "2027-12-23")).toMatchObject({ kind: "free", cost: 0 });
    expect(r.days.find((d) => d.date === "2027-12-24")).toMatchObject({ kind: "leave", cost: 0.5, holidayName: "Christmas Eve" });
  });

  it("doesn't count employer days as public holidays covered", () => {
    const s = settings({ extraDaysOff: [fixed("2027-12-24", 1, "Christmas Eve")] });
    expect(leaveFor({ depart: "2027-12-24", ret: "2027-12-27" }, s).holidaysCovered).toEqual(["Christmas Day"]);
  });

  it("a half day on the departure day stays at most half under any policy", () => {
    const s = settings({ departurePolicy: "half", extraDaysOff: [fixed("2027-12-24", 0.5)] });
    expect(leaveFor({ depart: "2027-12-24", ret: "2027-12-26" }, s).leaveDays).toBe(0.5);
    const evening = settings({ extraDaysOff: [fixed("2027-12-24", 0.5)] });
    expect(leaveFor({ depart: "2027-12-24", ret: "2027-12-26", departTime: "20:10" }, evening).leaveDays).toBe(0);
  });

  it("a fixed day on a weekend changes nothing", () => {
    const s = settings({ extraDaysOff: [fixed("2027-12-26", 1)] });
    expect(leaveOptions(s).freeDays).toEqual([]);
  });

  it("floating days add to their leave year's balance, not to the HR figure", () => {
    const s = settings({ extraDaysOff: [{ id: "b", name: "Birthday leave", kind: "floating", year: 2027, days: 1 }] });
    const credits = leaveCredits(s);
    const [y27] = leaveBalances([2027], s.leave, {}, [], [], credits);
    expect(y27.left).toBe(19);
    const entry = setDaysLeftNow(2027, 10, "2027-06-01", s.leave, undefined);
    expect(balanceOn(2027, "2027-06-01", s.leave, entry)).toBe(10);
    expect(leaveBalances([2027], s.leave, { 2027: entry }, [], [], credits)[0].left).toBe(11);
  });

  it("suggests weekday Christmas Eves and Chinese New Year eves ahead, skipping ones already added", () => {
    const got = suggestedExtraDays("2026-12-07", [fixed("2027-02-05", 0.5)]);
    // CNY eve 2027 (Fri 5 Feb) is already added; both Christmas Eves are weekdays.
    expect(got.map((d) => d.date)).toEqual(["2026-12-24", "2027-12-24"]);
    expect(suggestedExtraDays("2027-12-07", []).map((d) => d.date)).toEqual(["2027-12-24"]); // 2028 CNY not published
    expect(suggestedExtraDays("2026-12-07", []).map((d) => d.date)).toEqual(["2026-12-24", "2027-02-05", "2027-12-24"]);
  });
});

describe("holidays the person adds", () => {
  const polling = { date: "2027-06-15", name: "Polling Day" };

  it("count as public holidays", () => {
    const s = settings({ userHolidays: [polling] });
    const r = leaveFor({ depart: "2027-06-14", ret: "2027-06-16" }, s);
    expect(r.leaveDays).toBe(2);
    expect(r.holidaysCovered).toEqual(["Polling Day"]);
  });

  it("are marked added until MOM's data has the date, which then wins", () => {
    expect(userHolidayStatus(polling)).toBe("added");
    expect(userHolidayStatus({ date: "2027-08-09", name: "National Day" })).toBe("confirmed");
    expect(holidaysFor([{ date: "2027-08-09", name: "Mine" }]).filter((h) => h.observed === "2027-08-09")).toHaveLength(1);
  });

  it("don't make an unpublished year look published", () => {
    expect(publishedYears(holidaysFor([{ date: "2028-01-01", name: "New Year's Day" }])).has(2028)).toBe(false);
  });
});

describe("holidays not published yet", () => {
  it("flags windows in a year MOM hasn't published", () => {
    expect(countLeave("2027-11-19", "2027-11-25").holidaysPending).toBe(false);
    expect(countLeave("2027-12-30", "2028-01-04").holidaysPending).toBe(true);
    expect(countLeave("2028-03-01", "2028-03-05").holidaysPending).toBe(true);
  });
});
