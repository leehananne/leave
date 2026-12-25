import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ModelTurn, type Ask } from "./intake";

/** Fast and cheap enough for a chat; the job is short extraction, not reasoning (D-018). */
const MODEL = "claude-sonnet-5-6";

/** MODEL's price in US$ per million tokens (platform.claude.com/docs → Pricing, 25 Dec 2026). Change it with MODEL. */
const PRICE = { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 };

type Usage = Pick<Anthropic.Usage, "input_tokens" | "cache_creation_input_tokens" | "cache_read_input_tokens" | "output_tokens">;

/** What one answer cost, in US$. */
export const costOf = (u: Usage) =>
  (u.input_tokens * PRICE.input + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite +
    (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead + u.output_tokens * PRICE.output) / 1_000_000;

/** Claude answered, but not with a usable turn: it declined, ran out of room, or didn't match the schema. */
export class NoTurnError extends Error {}

/** The model call behind the intake chat. Server only: it holds the API key. `onCost` hears what each answer cost. */
export function claudeAsk(apiKey: string, system: string, onCost?: (usd: number) => void): Ask {
  // Two calls at most per turn (the second is the repair), each tried twice, inside the route's 60 s.
  const client = new Anthropic({ apiKey, timeout: 13_000, maxRetries: 1 });
  const format = zodOutputFormat(ModelTurn);
  return async (messages) => {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages,
      output_config: { effort: "low", format },
    });
    onCost?.(costOf(res.usage));
    // Checked before parsing: a refusal or a cut-off answer isn't JSON.
    if (res.stop_reason !== "end_turn") throw new NoTurnError(`stopped: ${res.stop_reason}`);
    const text = res.content.find((b) => b.type === "text")?.text ?? "";
    try {
      return format.parse(text);
    } catch {
      throw new NoTurnError("answer didn't match the schema");
    }
  };
}
