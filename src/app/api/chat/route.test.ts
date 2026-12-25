import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_PEOPLE } from "@/lib/data/fixtures";
import type { ModelTurn } from "@/lib/intake/intake";

const h = vi.hoisted(() => ({ user: null as { id: string } | null, ask: vi.fn(), prompt: "", cost: 0, rpc: vi.fn(), admin: true }));
vi.mock("@/lib/supabase/config", () => ({ AUTH_ENABLED: true }));
vi.mock("@/lib/supabase/server", () => ({ supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: h.user } }) } }) }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => (h.admin ? { rpc: h.rpc } : null) }));
vi.mock("@/lib/supabase/settings-db", () => ({ fetchSettings: async () => null }));
vi.mock("@/lib/supabase/people-db", () => ({ fetchPeople: async () => SAMPLE_PEOPLE }));
vi.mock("@/lib/intake/claude", () => ({
  NoTurnError: class NoTurnError extends Error {},
  claudeAsk: (_key: string, system: string, onCost: (usd: number) => void) => {
    h.prompt = system;
    return (messages: unknown) => {
      onCost(h.cost);
      return h.ask(messages);
    };
  },
}));

import { NoTurnError } from "@/lib/intake/claude";
import { POST } from "./route";

const turn: ModelTurn = {
  trip: { name: "Lisbon", countryCode: "PT", airports: [{ city: "Lisbon", code: "LIS" }], activities: ["food"], minDays: null, maxDays: null, months: [], dates: null, cabin: null, maxStops: null, maxLeave: null, people: [] },
  reply: "How long?", quickReplies: ["A week"],
};
const post = async (body: unknown) => {
  const res = await POST(new Request("http://test/api/chat", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const hello = { messages: [{ role: "me", text: "Lisbon for food" }], trip: null };

describe("POST /api/chat", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    h.user = { id: "u1" };
    h.ask.mockReset().mockResolvedValue(turn);
    h.rpc.mockReset().mockResolvedValue({ error: null });
    h.cost = 0.01;
    h.admin = true;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("answers a signed-in person", async () => {
    expect(await post(hello)).toEqual({ status: 200, body: { reply: "How long?", quickReplies: ["A week"], trip: turn.trip, countries: { LIS: "PT" } } });
    expect(h.prompt).toContain("Flights leave from SIN");
    expect(h.prompt).toContain('"name":"Mum"');
  });

  it("never calls Claude without a key, a session or a readable message", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await post(hello)).status).toBe(503);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    for (const bad of ["not json", { messages: [], trip: null }, { ...hello, messages: [{ role: "me", text: "x".repeat(200_000) }] }]) expect((await post(bad)).status).toBe(400);
    h.user = null;
    expect((await post(hello)).status).toBe(401);
    expect(h.ask).not.toHaveBeenCalled();
  });

  it("turns Claude's failures into something to show", async () => {
    h.ask.mockRejectedValueOnce(new NoTurnError("stopped: refusal"));
    expect(await post(hello)).toMatchObject({ status: 502, body: { error: "no_answer" } });
    h.ask.mockRejectedValueOnce(Anthropic.APIError.generate(429, undefined, "slow down", new Headers()));
    expect(await post(hello)).toMatchObject({ status: 503, body: { error: "busy" } });
    h.ask.mockRejectedValueOnce(new Anthropic.APIConnectionError({ message: "down" }));
    expect(await post(hello)).toMatchObject({ status: 502, body: { error: "claude" } });
  });

  it("counts each message for the person who sent it, and nothing they typed", async () => {
    await post(hello);
    expect(h.rpc.mock.calls).toEqual([["count_chat", { person: "u1", failed: false, usd: 0.01 }]]);
    h.ask.mockRejectedValueOnce(new NoTurnError("stopped: refusal"));
    await post(hello);
    expect(h.rpc).toHaveBeenLastCalledWith("count_chat", { person: "u1", failed: true, usd: 0.01 });
  });

  it("doesn't count a message that never reached Claude", async () => {
    await post("not json");
    h.user = null;
    await post(hello);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("answers even when counting fails or isn't set up", async () => {
    h.rpc.mockResolvedValueOnce({ error: { message: "no such function" } });
    expect((await post(hello)).status).toBe(200);
    h.rpc.mockRejectedValueOnce(new Error("offline"));
    expect((await post(hello)).status).toBe(200);
    h.admin = false;
    expect((await post(hello)).status).toBe(200);
  });
});
