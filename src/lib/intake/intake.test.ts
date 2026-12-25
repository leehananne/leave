import { describe, expect, it, vi } from "vitest";
import { countryOfAirport } from "@/lib/data/airports";
import { PLACES } from "@/lib/data/places";
import { SAMPLE_PEOPLE } from "@/lib/data/fixtures";
import { checkTrip as check, matchPeople, mentionOf, newPerson, type IntakeContext, type Mentioned } from "./check";
import { IntakeRequest, systemPrompt, takeTurn, toModelMessages, type ModelMessage, type ModelTurn, type TripSoFar } from "./intake";

const ctx: IntakeContext = { today: "2026-12-16", homeAirport: "SIN", maxStops: 1, people: SAMPLE_PEOPLE };
const checkTrip = (t: TripSoFar, c: IntakeContext) => check(t, c, countryOfAirport);
const EMPTY: TripSoFar = { name: null, countryCode: null, airports: [], activities: [], minDays: null, maxDays: null, months: [], dates: null, cabin: null, maxStops: null, maxLeave: null, people: [] };
const LISBON: TripSoFar = { ...EMPTY, name: "Lisbon", countryCode: "PT", airports: [{ city: "Lisbon", code: "LIS" }], activities: ["food"], minDays: 9, maxDays: 11, months: [4, 5] };
const turn = (trip: TripSoFar, reply = "Okay.", quickReplies: string[] = []): ModelTurn => ({ trip, reply, quickReplies });
const said = (text: string) => [{ role: "me" as const, text }];
const error = (t: TripSoFar) => {
  const c = checkTrip(t, ctx);
  return c.state === "invalid" ? c.error : c.state;
};

describe("airport list", () => {
  it("has every airport the built-in places use, in the right country", () => {
    for (const p of PLACES) for (const code of p.cities.flatMap((c) => c.codes)) expect([code, countryOfAirport(code)]).toEqual([code, p.countryCode]);
  });
  it("doesn't know city codes", () => {
    expect(countryOfAirport("TYO")).toBeUndefined();
  });
});

describe("checkTrip", () => {
  it("builds a draft for a place outside the built-in list, with the defaults", () => {
    expect(checkTrip(LISBON, ctx)).toEqual({
      state: "ready",
      draft: {
        name: "Lisbon", countryCode: "PT", localName: undefined, airports: ["LIS"], activity: "food", lengths: [9, 10, 11],
        months: [4, 5], earliest: "2027-04-01", latest: "2027-06-10", cabin: "economy", maxStops: 1, people: [],
      },
      newcomers: [],
    });
  });

  it("carries the flight limits and leave cap they asked for", () => {
    expect(checkTrip({ ...LISBON, cabin: "business", maxStops: 0, maxLeave: 3 }, ctx)).toMatchObject({ state: "ready", draft: { cabin: "business", maxStops: 0, maxLeave: 3 } });
  });

  it("is incomplete until there's a place, airports, an activity, a length and a time", () => {
    for (const gap of [{ name: null }, { countryCode: null }, { airports: [] }, { activities: [] }, { minDays: null }, { maxDays: null }, { months: [] }]) {
      expect(checkTrip({ ...LISBON, ...gap }, ctx).state).toBe("incomplete");
    }
  });

  it("refuses airports that don't exist, are elsewhere, are home, or are too many", () => {
    const at = (...codes: string[]) => ({ ...LISBON, airports: codes.map((code) => ({ city: "Lisbon", code })) });
    expect(error(at("LSB"))).toContain("LSB");
    expect(error(at("LIS", "MAD"))).toBe("MAD is in Spain, not Portugal. A trip's airports must all be in one country.");
    expect(error({ ...at("SIN"), countryCode: "SG" })).toContain("where you leave from");
    expect(error(at("LIS", "OPO", "FAO", "FNC", "PDL"))).toContain("up to 4 airports");
    const london = ["LHR", "LGW", "STN", "LTN", "LCY", "SEN"].map((code) => ({ city: "London", code }));
    expect(checkTrip({ ...LISBON, name: "London", countryCode: "GB", airports: london }, ctx)).toMatchObject({ state: "ready" });
    // A wrong code is caught before the rest is filled in.
    expect(error({ ...EMPTY, airports: [{ city: "Nowhere", code: "QQQ" }] })).toContain("Nowhere");
  });

  it("takes up to three goals, the first as the main one", () => {
    expect(checkTrip({ ...LISBON, activities: ["food", "beach", "food"] }, ctx)).toMatchObject({ draft: { activity: "food", alsoFor: ["beach"] } });
    expect(checkTrip({ ...LISBON, activities: ["food", "beach", "city", "hiking"] }, ctx)).toMatchObject({ draft: { activity: "food", alsoFor: ["beach", "city"] } });
  });

  it("tidies codes and drops repeats", () => {
    expect(checkTrip({ ...LISBON, airports: [{ city: "Lisbon", code: "lis " }, { city: "Lisbon", code: "LIS" }] }, ctx)).toMatchObject({ draft: { airports: ["LIS"] } });
  });

  it("searches exact dates as given: first day away to last day back", () => {
    const t = { ...LISBON, months: [], minDays: 7, maxDays: 9, dates: { from: "2027-03-20", to: "2027-04-10" } };
    expect(checkTrip(t, ctx)).toMatchObject({ state: "ready", draft: { earliest: "2027-03-20", latest: "2027-04-10", months: [3, 4] } });
  });

  it("trims exact dates to what's bookable, and refuses the ones that can't work", () => {
    const on = (from: string, to: string) => ({ ...LISBON, months: [], minDays: 5, maxDays: 5, dates: { from, to } });
    expect(checkTrip(on("2026-12-01", "2026-12-31"), ctx)).toMatchObject({ draft: { earliest: "2026-12-18", latest: "2026-12-31" } });
    expect(error(on("2027-03-20", "2027-03-22"))).toBe("A 5-day trip doesn't fit between those dates.");
    expect(error(on("2028-03-01", "2028-03-20"))).toContain("too far ahead");
    expect(error(on("2026-03-01", "2026-03-20"))).toContain("doesn't fit");
    expect(error(on("2027-04-10", "2027-03-20"))).toContain("Those dates don't work");
    expect(error(on("2027-02-30", "2027-03-20"))).toContain("Those dates don't work");
  });

  it("refuses lengths and stops the search can't do", () => {
    expect(error({ ...LISBON, minDays: 25, maxDays: 30 })).toContain("2–21 days");
    expect(error({ ...LISBON, maxStops: 5 })).toContain("1 or 2 stops");
  });
});

describe("the people in a trip", () => {
  const [mum, dad, kai] = SAMPLE_PEOPLE;
  const said = (name: string | null, ageGroup: Mentioned["ageGroup"] = "adult", id: string | null = null): Mentioned => ({ id, name, ageGroup });

  it("finds saved people by id, or else by name, each once", () => {
    const names = (...ms: Mentioned[]) => matchPeople(ms, SAMPLE_PEOPLE).map(({ person }) => person?.name);
    expect(names(mentionOf(dad), said(" mum "))).toEqual(["Dad", "Mum"]);
    expect(names(said("Mum"), said("Mum"))).toEqual(["Mum", undefined]);
    // The id wins, whichever comes first.
    expect(names(said("Mum"), said(null, "senior", "mum"))).toEqual([undefined, "Mum"]);
    expect(names(mentionOf(mum), mentionOf(mum))).toEqual(["Mum"]);
    expect(names(said(null), said("Mei", "teen", "gone"))).toEqual([undefined, undefined]);
  });

  it("puts saved people on the draft and lists the rest as newcomers", () => {
    const mei = said("Mei");
    expect(checkTrip({ ...LISBON, people: [mentionOf(mum), mei] }, ctx)).toMatchObject({ state: "ready", draft: { people: ["mum"] }, newcomers: [mei] });
  });

  it("counts school holidays for a child, saved or new", () => {
    const april = { ...LISBON, months: [4] };
    expect(checkTrip(april, ctx).state).toBe("ready");
    for (const child of [mentionOf(kai), said("Ana", "child")]) expect(error({ ...april, people: [child] })).toContain("No school holidays fit in Apr");
  });

  it("refuses more people than one search can seat", () => {
    expect(error({ ...LISBON, people: Array.from({ length: 9 }, () => said(null)) })).toContain("9");
  });

  it("gives someone new what their age group usually wants", () => {
    expect(newPerson(said(" Grandma ", "senior"), SAMPLE_PEOPLE)).toMatchObject({ name: "Grandma", mildMonths: true, easyJourneys: true, schoolHolidays: false, picture: { style: "letter", hue: "mustard" } });
  });
});

describe("takeTurn", () => {
  it("passes on the reply while something is missing, with the countries the page can't look up", async () => {
    const ask = vi.fn(async () => turn({ ...LISBON, minDays: null, maxDays: null }, " How long? ", ["A week", " ", "10 days"]));
    expect(await takeTurn(ask, said("Lisbon for food"), null, ctx)).toMatchObject({ reply: "How long?", quickReplies: ["A week", "10 days"], countries: { LIS: "PT" } });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("asks once more when the trip is wrong, saying what's wrong", async () => {
    const wrong = turn({ ...LISBON, airports: [{ city: "Lisbon", code: "LSB" }] }, "Ready.");
    const ask = vi.fn<(m: ModelMessage[]) => Promise<ModelTurn>>().mockResolvedValueOnce(wrong).mockResolvedValueOnce(turn(LISBON, "Flying into Lisbon."));
    const r = await takeTurn(ask, said("Lisbon, 10 days in spring, for food"), null, ctx);
    expect(r).toMatchObject({ reply: "Flying into Lisbon.", trip: { airports: [{ code: "LIS" }] }, countries: { LIS: "PT" } });
    const retry = ask.mock.calls[1][0];
    expect(retry.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(retry[2].content).toContain("LSB");
  });

  it("shows the problem instead of the reply when it's still wrong", async () => {
    const ask = vi.fn(async () => turn({ ...LISBON, minDays: 30, maxDays: 30 }, "All set!", ["Save"]));
    expect(await takeTurn(ask, said("a month in Lisbon"), null, ctx)).toMatchObject({ reply: "Trip length must be 2–21 days.", quickReplies: [] });
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

describe("toModelMessages", () => {
  it("starts with the person and puts the trip so far in their latest message", () => {
    const m = toModelMessages([{ role: "claude", text: "Where to?" }, ...said("Lisbon"), { role: "claude", text: "How long?" }, ...said("10 days")], LISBON);
    expect(m.map((x) => x.role)).toEqual(["user", "assistant", "user"]);
    expect(m[0].content).toBe("Lisbon");
    expect(m[2].content).toMatch(/^<trip_so_far>\{.*"LIS".*\}<\/trip_so_far>\n10 days$/);
  });

  it("keeps long chats short, still starting with the person", () => {
    const long = Array.from({ length: 61 }, (_, i) => ({ role: i % 2 ? ("claude" as const) : ("me" as const), text: String(i) }));
    const m = toModelMessages(long, null);
    expect(m.length).toBeLessThanOrEqual(20);
    expect(m[0].role).toBe("user");
    expect(m[m.length - 1].content).toBe("60");
  });
});

describe("IntakeRequest", () => {
  it("needs the person to have spoken last, within limits", () => {
    const ok = (messages: unknown) => IntakeRequest.safeParse({ messages, trip: null }).success;
    expect(ok(said("Hi"))).toBe(true);
    expect(ok([])).toBe(false);
    expect(ok([...said("Hi"), { role: "claude", text: "Hello" }])).toBe(false);
    expect(ok(said("x".repeat(2001)))).toBe(false);
    expect(ok([{ role: "system", text: "Hi" }])).toBe(false);
  });
});

describe("systemPrompt", () => {
  it("gives the date, home airport, sale horizon and season table", () => {
    const p = systemPrompt(ctx);
    expect(p).toContain("Today is Wednesday 2026-12-16. Flights leave from SIN. Airlines sell about 11 months ahead, to 2027-11-11.");
    expect(p).toMatch(/^- foliage: Tokyo Nov, Dec; .*Queenstown Apr, May$/m);
  });

  it("lists the saved people, or says there are none", () => {
    expect(systemPrompt(ctx)).toContain('- {"id":"mum","name":"Mum","ageGroup":"senior"}');
    expect(systemPrompt({ ...ctx, people: [] })).toContain("None yet.");
  });
});
