import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ModelTurn, type Ask } from "./intake";

/** Fast and cheap enough for a chat; the job is short extraction, not reasoning (D-018). */
const MODEL = "claude-sonnet-5-6";

/** Claude answered, but not with a usable turn: it declined, ran out of room, or didn't match the schema. */
export class NoTurnError extends Error {}

/** The model call behind the intake chat. Server only: it holds the API key. */
export function claudeAsk(apiKey: string, system: string): Ask {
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
