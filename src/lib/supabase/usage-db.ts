import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * How often Leave is used (migration 0012, D-031). Counts only, never what was typed, and a count that fails
 * never gets in anyone's way. Fare checks are counted by the database itself.
 */

/** From the browser, as the signed-in person. The database decides whether this is a new visit. */
export const countOpen = (sb: SupabaseClient) => quietly(() => sb.rpc("count_open"));

/** From the server, with the secret key. `usd` is what Claude charged for the turn, whether or not it was usable. */
export const countChat = (sb: SupabaseClient, person: string, { failed, usd }: { failed: boolean; usd: number }) =>
  quietly(() => sb.rpc("count_chat", { person, failed, usd }));

async function quietly(call: () => PromiseLike<{ error: { message: string } | null }>) {
  try {
    const { error } = await call();
    if (error) console.warn("Usage not counted:", error.message);
  } catch (e) {
    console.warn("Usage not counted:", e);
  }
}
