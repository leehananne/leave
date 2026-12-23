import { describe, expect, it, vi } from "vitest";
import { countryOfAirport } from "@/lib/data/airports";
import { PLACES } from "@/lib/data/places";
import { checkTrip, IntakeRequest, systemPrompt, takeTurn, toModelMessages, type IntakeContext, type ModelMessage, type ModelTurn, type TripSoFar } from "./intake";

const ctx: IntakeContext = { today: "2026-12-16", homeAirport: "SIN", maxStops: 1 };
const EMPTY: TripSoFar = { name: null, countryCode: null, airports: [], activity: null, minDays: null, maxDays: null, months: [], dates: null, cabin: null, maxStops: null, maxLeave: null };
const LISBON: TripSoFar = { ...EMPTY, name: "Lisbon", countryCode: "PT", airports: [{ city: "Lisbon", code: "LIS" }], activity: "food", minDays: 9, maxDays: 11, months: [4, 5] };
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
        months: [4, 5], earliest: "2027-04-01", latest: "2027-06-10", cabin: "economy", maxStops: 1,
      },
    });
  });

  it("carries the flight limits and leave cap they asked for", () => {
    expect(checkTrip({ ...LISBON, cabin: "business", maxStops: 0, maxLeave: 3 }, ctx)).toMatchObject({ state: "ready", draft: { cabin: "business", maxStops: 0, maxLeave: 3 } });
  });

  it("is incomplete until there's a place, airports, an activity, a length and a time", () => {
    for (const gap of [{ name: null }, { countryCode: null }, { airports: [] }, { activity: null }, { minDays: null }, { maxDays: null }, { months: [] }]) {
      expect(checkTrip({ ...LISBON, ...gap }, ctx).state).toBe("incomplete");
    }
  });

  it("refuses airports that don't exist, are elsewhere, are home, or are too many", () => {
    const at = (...codes: string[]) => ({ ...LISBON, airports: codes.map((code) => ({ city: "Lisbon", code })) });
    expect(error(at("LSB"))).toContain("LSB");
    expect(error(at("LIS", "MAD"))).toBe("MAD is in Spain, not Portugal. A trip's airports must all be in one country.");
    expect(error({ ...at("SIN"), countryCode: "SG" })).toContain("where you leave from");
    expect(error(at("LIS", "OPO", "FAO", "FNC", "PDL"))).toContain("up to 4 airports");
    // A wrong code is caught before the rest is filled in.
    expect(error({ ...EMPTY, airports: [{ city: "Nowhere", code: "QQQ" }] })).toContain("Nowhere");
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

describe("takeTurn", () => {
  it("passes on the reply and holds the draft back while something is missing", async () => {
    const ask = vi.fn(async () => turn({ ...LISBON, minDays: null, maxDays: null }, " How long? ", ["A week", " ", "10 days"]));
    expect(await takeTurn(ask, said("Lisbon for food"), null, ctx)).toMatchObject({ reply: "How long?", quickReplies: ["A week", "10 days"], draft: null });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("asks once more when the trip is wrong, saying what's wrong", async () => {
    const wrong = turn({ ...LISBON, airports: [{ city: "Lisbon", code: "LSB" }] }, "Ready.");
    const ask = vi.fn<(m: ModelMessage[]) => Promise<ModelTurn>>().mockResolvedValueOnce(wrong).mockResolvedValueOnce(turn(LISBON, "Flying into Lisbon."));
    const r = await takeTurn(ask, said("Lisbon, 10 days in spring, for food"), null, ctx);
    expect(r).toMatchObject({ reply: "Flying into Lisbon.", draft: { airports: ["LIS"] } });
    const retry = ask.mock.calls[1][0];
    expect(retry.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(retry[2].content).toContain("LSB");
  });

  it("shows the problem instead of the reply when it's still wrong", async () => {
    const ask = vi.fn(async () => turn({ ...LISBON, minDays: 30, maxDays: 30 }, "All set!", ["Save"]));
    expect(await takeTurn(ask, said("a month in Lisbon"), null, ctx)).toMatchObject({ reply: "Trip length must be 2–21 days.", quickReplies: [], draft: null });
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
    expect(p).toMatch(/- foliage: .*JP Oct, Nov, Dec/);
  });
});
