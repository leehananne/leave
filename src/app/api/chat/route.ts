import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { DEFAULT_SETTINGS } from "@/lib/domain";
import { todaySG } from "@/lib/fares/refresh-db";
import type { IntakeContext } from "@/lib/intake/check";
import { claudeAsk, NoTurnError } from "@/lib/intake/claude";
import { IntakeRequest, systemPrompt, takeTurn, type Ask } from "@/lib/intake/intake";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { fetchPeople } from "@/lib/supabase/people-db";
import { fetchSettings } from "@/lib/supabase/settings-db";
import { countChat } from "@/lib/supabase/usage-db";

export const maxDuration = 60;

const MAX_BODY = 100_000;

const fail = (status: number, error: string, message: string) => NextResponse.json({ error, message }, { status });

/**
 * POST /api/chat  { messages: { role: "me" | "claude", text }[], trip: TripSoFar | null }
 * One turn of the add-trip chat: Claude's reply and the trip so far. The page checks the trip, lets
 * the person change it, and saves it when they confirm. What was typed isn't stored, only that a message was sent (D-031).
 */
export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!AUTH_ENABLED || !apiKey) return fail(503, "not_connected", "The chat isn't connected on this deploy. Use the form instead.");

  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return fail(401, "signed_out", "You're signed out. Sign in again to use the chat.");

  const raw = await req.text();
  const body = raw.length > MAX_BODY ? undefined : IntakeRequest.safeParse(parseJson(raw));
  if (!body?.success) return fail(400, "bad_request", "I couldn't read that message. Try a shorter one, or start again.");

  const [row, people] = await Promise.all([fetchSettings(sb), fetchPeople(sb)]);
  const settings = row?.settings ?? DEFAULT_SETTINGS;
  const ctx: IntakeContext = { today: todaySG(), homeAirport: settings.homeAirport, maxStops: settings.maxStops, people };
  let usd = 0;
  const res = await answer(claudeAsk(apiKey, systemPrompt(ctx), (cost) => (usd += cost)), body.data, ctx);
  const admin = supabaseAdmin();
  if (admin) await countChat(admin, auth.user.id, { failed: !res.ok, usd });
  return res;
}

async function answer(ask: Ask, { messages, trip }: z.infer<typeof IntakeRequest>, ctx: IntakeContext) {
  try {
    return NextResponse.json(await takeTurn(ask, messages, trip, ctx));
  } catch (e) {
    if (e instanceof NoTurnError) {
      console.warn("Chat turn unusable:", e.message);
      return fail(502, "no_answer", "I didn't get that. Try saying it another way, or use the form.");
    }
    if (e instanceof Anthropic.APIError) {
      console.error("Claude API error:", e.status, e.name, e.message);
      if (e instanceof Anthropic.RateLimitError || e.status === 529) return fail(503, "busy", "Claude is busy right now. Try again in a minute.");
      return fail(502, "claude", "I couldn't reach Claude. Try again, or use the form.");
    }
    throw e;
  }
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
