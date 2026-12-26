import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/domain";

const h = vi.hoisted(() => ({
  user: { id: "me" } as { id: string } | null, own: { id: "t1" } as { id: string } | null, allowlist: ["NH"], refused: null as string | null,
  trip: {} as Record<string, unknown>, checkDates: vi.fn(),
}));
vi.mock("@/lib/supabase/config", () => ({ AUTH_ENABLED: true }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({}) }));
vi.mock("@/lib/supabase/people-db", () => ({ fetchPeople: async () => [] }));
vi.mock("@/lib/supabase/settings-db", () => ({ fetchSettings: async () => null }));
vi.mock("@/lib/fares/serpapi", async (real) => ({ ...(await real<object>()), serpApiSource: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: h.user } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: h.own, error: null }) }) }) }),
  }),
}));
vi.mock("@/lib/fares/refresh-db", () => ({
  loadTrip: async () => ({ trip: h.trip, owner: "me" }), todaySG: () => "2026-12-26", checkDates: h.checkDates,
  settingsFor: async () => ({ ...DEFAULT_SETTINGS, allowlist: h.allowlist }), oneCheckAllowed: async () => h.refused,
}));
import { POST } from "./route";

const ask = async (body: unknown) => {
  const r = await POST(new Request("http://x/", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id: "t1" }) });
  return [r.status, await r.json()] as const;
};
const dates = { depart: "2027-10-20", ret: "2027-10-25" };

describe("POST /api/trips/{id}/check", () => {
  beforeEach(() => {
    vi.stubEnv("SERPAPI_KEY", "test");
    Object.assign(h, { user: { id: "me" }, own: { id: "t1" }, allowlist: ["NH"], refused: null });
    h.trip = {
      id: "t1", name: "Japan", countryCode: "JP", activity: "foliage", airports: ["HND"], lengths: [6], earliest: "2027-10-01", latest: "2027-11-11",
      months: [10, 11], cabin: "economy", maxStops: 1, status: "watching", fetchedAt: "2026-12-20T00:00:00Z", priced: [],
    };
    h.checkDates.mockReset().mockResolvedValue(true);
  });

  it("prices one of the trip's dates", async () => {
    expect(await ask(dates)).toEqual([200, { found: true }]);
    expect(h.checkDates.mock.calls[0][2]).toMatchObject(dates);
  });

  it("never searches for someone else's trip, a booked one, other dates, or past the allowance", async () => {
    h.user = null;
    expect((await ask(dates))[0]).toBe(401);
    Object.assign(h, { user: { id: "me" }, own: null });
    expect((await ask(dates))[0]).toBe(404);
    h.own = { id: "t1" };
    expect((await ask({ ...dates, ret: "2027-10-30" }))[0]).toBe(400);
    h.refused = "Nearly used up";
    expect(await ask(dates)).toEqual([429, { message: "Nearly used up" }]);
    h.trip.status = "booked";
    expect((await ask(dates))[0]).toBe(409);
    expect(h.checkDates).not.toHaveBeenCalled();
  });
});
