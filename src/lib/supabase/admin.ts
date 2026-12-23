import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

/**
 * The fare job's client: the secret key (SUPABASE_SECRET_KEY), which bypasses row-level security, so every query
 * must name the trip or owner it's for. Server only: imported by route handlers, never by a client component.
 */
export function supabaseAdmin(): SupabaseClient | null {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!SUPABASE_URL || !key) return null;
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
