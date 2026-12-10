import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";

/** For route handlers: reads and writes the session cookies of the current request. Create one per request. */
export async function supabaseServer() {
  const jar = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (toSet) => toSet.forEach(({ name, value, options }) => jar.set(name, value, options)),
    },
  });
}
