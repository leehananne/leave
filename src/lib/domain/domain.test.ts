import { describe, expect, it } from "vitest";
import {
  countLeave,
  itineraryAllowed,
  cleanAllowlist,
  sharedAlliance,
  enumerateWindows,
  rank,
  bookingSignal,
  compare,
  hueFor,
  DEFAULT_SETTINGS,
  fmtRange,
  letterPicture,
  type Party,
  type Person,
  type PricedWindow,
  type Segment,
} from ".";

describe("leave counting (domain-rules.md §2 test cases)", () => {
  // These cases assume no evening discount: departure time unknown → full day.
  const cases: [string, string, number, number][] = [
    ["2027-05-15", "2027-05-23", 3, 9], // Tue 18, Wed 19, Fri 21
    ["2027-03-20", "2027-03-28", 4, 9], // 22–25 Mar; 26 is Good Friday
    ["2027-02-05", "2027-02-08", 1, 4], // Fri 5; Mon 8 is the observed CNY holiday
    ["2027-08-07", "2027-08-09", 0, 3], // National Day Mon 9
  ];
  it.each(cases)("%s → %s costs %d leave, %d days off", (d, r, leave, off) => {
    const res = countLeave(d, r);
    expect(res.leaveDays).toBe(leave);
    expect(res.daysOff).toBe(off);
  });

  it("weekday departure at or after 19:00 costs no leave (D-009)", () => {
    expect(countLeave("2027-11-19", "2027-11-25", { departTime: "19:40" }).leaveDays).toBe(4);
    expect(countLeave("2027-11-19", "2027-11-25", { departTime: "18:59" }).leaveDays).toBe(5);
    expect(countLeave("2027-11-19", "2027-11-25", { departTime: "19:40", departurePolicy: "full" }).leaveDays).toBe(5);
    expect(countLeave("2027-11-19", "2027-11-25", { departurePolicy: "half" }).leaveDays).toBe(4.5);
  });

  it("marks pips: free evening, weekend, leave, holiday", () => {
    const kinds = countLeave("2027-02-05", "2027-02-08", { departTime: "20:00" }).days.map((d) => d.kind);
    expect(kinds).toEqual(["free", "holiday", "weekend", "holiday"]);
  });

  it("Saturday holiday frees the weekday the company names", () => {
    const base = countLeave("2027-04-26", "2027-05-04").leaveDays; // Labour Day falls on Sat 1 May
    const lieu = countLeave("2027-04-26", "2027-05-04", { saturdayPolicy: "company", inLieuDates: ["2027-05-03"] }).leaveDays;
    expect(base - lieu).toBe(1);
  });

  it("efficiency divides by max(L, 0.5)", () => {
    expect(countLeave("2027-08-07", "2027-08-09").efficiency).toBe(6);
  });
});

describe("allowlist (domain-rules.md §3)", () => {
  const seg = (marketing: string, operating: string): Segment => ({
    from: "SIN", to: "HND", marketing, operating, departs: "", arrives: "",
  });
  it("filters on the operating carrier of every segment", () => {
    const allow = ["SQ", "JL", "NH"];
    expect(itineraryAllowed([seg("SQ", "SQ")], allow)).toBe(true);
    expect(itineraryAllowed([seg("JL", "BA")], allow)).toBe(false); // JL-numbered, BA-operated
    expect(itineraryAllowed([seg("SQ", "SQ"), seg("SQ", "MU")], allow)).toBe(false);
    expect(itineraryAllowed([seg("QF", "QF")], allow)).toBe(false); // not picked
    expect(itineraryAllowed([seg("QF", "QF")], [...allow, "QF"])).toBe(true); // nothing is blocked once it's picked
  });
  it("starts with every airline off", () => {
    expect(DEFAULT_SETTINGS.allowlist).toEqual([]);
    expect(itineraryAllowed([seg("SQ", "SQ")], DEFAULT_SETTINGS.allowlist)).toBe(false);
  });
  it("counts a merged airline as the one that bought it", () => {
    expect(itineraryAllowed([seg("OZ", "OZ")], ["KE"])).toBe(true);
    expect(cleanAllowlist(["SQ", "OZ", "KE", "ZZ", "SQ"])).toEqual(["SQ", "KE"]);
  });
  it("knows when one alliance covers the whole journey", () => {
    expect(sharedAlliance([seg("SQ", "SQ"), seg("SQ", "NH")])).toBe("Star Alliance");
    expect(sharedAlliance([seg("SQ", "SQ"), seg("SQ", "TR")])).toBeUndefined();
  });
});

describe("window enumeration", () => {
  it("creates every (depart, return) pair for each length", () => {
    const ws = enumerateWindows("2027-11-01", "2027-11-10", [5, 7]);
    expect(ws).toHaveLength(6 + 4);
    expect(ws[0]).toEqual({ depart: "2027-11-01", ret: "2027-11-05" });
  });
});

const W = (depart: string, ret: string, price: number, season: number, extra: Partial<PricedWindow> = {}): PricedWindow => ({
  depart, ret, price, season, seasonNote: "", confidence: "detailed", fetchedAt: "2027-01-01T00:00:00Z",
  carrier: "SQ", stops: 0, flightMinutes: 420, ...extra,
});

describe("ranking (ranking-algorithm.md §8 worked example)", () => {
  const s = { ...DEFAULT_SETTINGS, mu: 600, lambda: 200, departurePolicy: "full" as const };
  const windows = [W("2027-05-15", "2027-05-23", 1150, 0.8), W("2027-05-22", "2027-05-30", 980, 0.8), W("2027-05-01", "2027-05-09", 1400, 0.5)];

  it("matches the worked costs and order", () => {
    const r = rank(windows, s);
    expect(r.all.map((w) => Math.round(w.cost))).toEqual([1870, 2100, 2700]);
    expect(r.all.map((w) => w.depart)).toEqual(["2027-05-15", "2027-05-22", "2027-05-01"]);
    expect(r.top[0].archetypes).toEqual(["best", "leave", "season", "value"]);
  });

  it("keeps overlapping windows out of the top 3 (§6), even in the §8 example", () => {
    // W1 15–23 May and W2 22–30 May share 22–23 May, so W2 can't sit beside W1.
    const r = rank(windows, s);
    expect(r.top.map((w) => w.depart)).toEqual(["2027-05-15", "2027-05-01"]);
  });

  it("is invariant to input order", () => {
    const a = rank(windows, s).all.map((w) => w.key);
    const b = rank([...windows].reverse(), s).all.map((w) => w.key);
    expect(b).toEqual(a);
  });

  it("raising λ never moves a higher-leave window up", () => {
    const pos = (lambda: number) => rank(windows, { ...s, lambda }).all.findIndex((w) => w.depart === "2027-05-22");
    for (let l = 0; l < 600; l += 50) expect(pos(l + 50)).toBeGreaterThanOrEqual(pos(l));
  });

  it("explains the gap and the λ that flips it", () => {
    const r = rank(windows, s);
    const c = compare(r.all[0], r.all[1], s);
    expect(Math.round(c.costGap)).toBe(230);
    expect(c.flipLambda).toBeCloseTo(85); // below S$85 a leave day, the cheaper window wins
  });

  it("drops Pareto-dominated windows and keeps the top 3 apart", () => {
    const r = rank([...windows, W("2027-05-16", "2027-05-24", 1500, 0.5)], s);
    expect(r.all.find((w) => w.depart === "2027-05-16")!.dominated).toBe(true);
    expect(r.top.map((w) => w.depart)).not.toContain("2027-05-16");
  });
});

describe("ranking for a group (D-020)", () => {
  const s = { ...DEFAULT_SETTINGS, mu: 600, lambda: 200, departurePolicy: "full" as const };
  const senior: Person = { id: "mum", isMe: false, name: "Mum", ageGroup: "senior", onLap: false, mildMonths: true, easyJourneys: true, schoolHolidays: false, picture: letterPicture("sky") };
  const may = W("2027-05-15", "2027-05-23", 1150, 0.8), june = W("2027-06-05", "2027-06-13", 980, 0.8);

  it("ranks on the average fare, so everyone doubling up changes nothing", () => {
    const four = (w: PricedWindow) => ({ ...w, price: w.price * 4 });
    const one = rank([may, june], s), all = rank([may, june].map(four), s, { size: 4, mild: [], easy: [] });
    expect(all.all.map((w) => [w.key, w.cost])).toEqual(one.all.map((w) => [w.key, w.cost]));
    expect(all.all[0].price).toBe(one.all[0].price * 4);
  });

  it("puts milder dates ahead for someone who favours them, unless there's no climate data", () => {
    const mild = { ...may, price: 1100, weather: { low: 15, high: 23 } }, hot = { ...may, depart: "2027-07-17", ret: "2027-07-25", price: 1000, weather: { low: 25, high: 33 } };
    const first = (p?: Party) => rank([mild, hot], { ...s, lambda: 0 }, p).all[0].depart;
    expect(first()).toBe(hot.depart);
    expect(first({ size: 1, mild: [senior], easy: [] })).toBe(mild.depart);
    expect(rank([may], s).all[0].components).not.toHaveProperty("weather");
    expect(rank([may], s, { size: 1, mild: [senior], easy: [] }).all[0].components.weather).toBe(0);
  });

  it("doubles stops and extra hours for easier journeys, and keeps the direct flight in the running", () => {
    const direct = { ...may, price: 1200, flightMinutes: 420 }, stops = { ...may, depart: "2027-05-29", ret: "2027-06-06", price: 1100, stops: 1, flightMinutes: 600 };
    const easy = { size: 1, mild: [], easy: [senior] };
    const cost = (p?: Party) => rank([direct, stops], s, p).all.find((w) => w.stops === 1)!.components;
    expect(cost(easy)).toMatchObject({ stops: 2 * cost().stops, duration: 2 * cost().duration });
    expect(rank([direct, stops], s, easy).all.every((w) => !w.dominated)).toBe(true);
  });
});

describe("booking signal (ranking-algorithm.md §7)", () => {
  const w = W("2027-05-15", "2027-05-23", 1000, 0.8);
  const history = [1200, 1210, 1190].map((price, i) => ({ date: `2027-01-0${i + 1}`, price }));
  it("uses Google's level, or the price against its history", () => {
    expect(bookingSignal({ ...w, priceLevel: "low" })).toBe("good");
    expect(bookingSignal({ ...w, priceLevel: "high" })).toBe("high");
    expect(bookingSignal({ ...w, priceLevel: "typical" })).toBe("typical");
    expect(bookingSignal({ ...w, history })).toBe("good");
    expect(bookingSignal({ ...w, price: 1200, history })).toBe("typical");
  });
  it("says nothing when there's neither, as in some group searches", () => {
    expect(bookingSignal(w)).toBeUndefined();
    expect(bookingSignal({ ...w, history: history.slice(0, 2) })).toBeUndefined();
  });
});

describe("presentation helpers", () => {
  it("derives stamp hue from the country code", () => {
    expect(hueFor("JP")).toBe("sky");
    expect(hueFor("jp")).toBe(hueFor("JP"));
  });
  it("formats ranges per the content rules", () => {
    expect(fmtRange("2027-11-19", "2027-11-25")).toBe("Fri 19 – Thu 25 Nov");
    expect(fmtRange("2027-11-26", "2027-12-02")).toBe("Fri 26 Nov – Thu 2 Dec");
  });
});
