import { after, NextResponse } from "next/server";
import { DEFAULT_SETTINGS } from "@/lib/domain";
import { isWatched } from "@/lib/data/bookings";
import { accountAllowance, executeRefresh, loadTrip, searchKey, settingsFor, startRefresh, todaySG, type RefreshReason } from "@/lib/fares/refresh-db";
import { serpApiSource } from "@/lib/fares/serpapi";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { supabaseServer } from "@/lib/supabase/server";
import { fetchPeople } from "@/lib/supabase/people-db";
import { fetchSettings } from "@/lib/supabase/settings-db";

/** Room for the run that continues after the response (`after`): two rounds of parallel searches, 1–11 s each. */
export const maxDuration = 60;

/** Same trip, same search, priced this recently: the earlier run is returned instead of spending searches again. */
const REUSE_MS = 10 * 60_000;

/**
 * POST /api/trips/{id}/refresh  { reason?: "saved" | "manual", fresh?: boolean }
 * Starts a fare refresh for one of the signed-in person's trips and answers at once with the run's id; the run
 * continues in the background and the finding screen follows it in `fare_refreshes`. `fresh` skips a recent run with
 * the same dates and places: the person's airlines changed, which the search key doesn't cover.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const admin = supabaseAdmin();
  if (!AUTH_ENABLED || !admin || !process.env.SERPAPI_KEY)
    return NextResponse.json({ error: "not_connected", message: "Fare checks aren't connected on this deploy." }, { status: 503 });

  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "signed_out" }, { status: 401 });

  // Read through row-level security first: only the trip's owner gets past this.
  const own = await sb.from("trips").select("id").eq("id", id).maybeSingle();
  if (own.error) return NextResponse.json({ error: "db", message: own.error.message }, { status: 500 });
  if (!own.data) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const loaded = await loadTrip(admin, id);
  if (!loaded) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { trip } = loaded;
  // Pausing only stops the daily checks; asking for one still works.
  if (!isWatched(trip)) return NextResponse.json({ error: "not_watching", message: "This trip is booked, so its prices aren't checked." }, { status: 409 });

  const body = (await req.json().catch(() => ({}))) as { reason?: string; fresh?: boolean };
  const reason: RefreshReason = body.reason === "saved" ? "saved" : "manual";

  const recent = body.fresh ? null : await admin.from("fare_refreshes").select("id")
    .eq("trip_id", id).eq("status", "done").eq("search_key", searchKey(trip))
    .gt("finished_at", new Date(Date.now() - REUSE_MS).toISOString())
    .order("finished_at", { ascending: false }).limit(1).maybeSingle<{ id: string }>();
  if (recent?.data) return NextResponse.json({ id: recent.data.id, started: false });

  const settings = await settingsFor(admin, loaded.owner, (await fetchSettings(sb))?.settings ?? DEFAULT_SETTINGS);
  const people = await fetchPeople(sb);
  const run = await startRefresh(admin, trip, reason);
  if (run.started)
    after(() => executeRefresh(admin, run.id, trip, settings, people, { source: serpApiSource(), today: todaySG(), allowance: accountAllowance() }));
  return NextResponse.json(run, { status: run.started ? 202 : 200 });
}
