import { NextResponse } from "next/server";
import { DEFAULT_SETTINGS } from "@/lib/domain";
import { isDue } from "@/lib/fares/refresh";
import { executeRefresh, pooledAllowance, RESERVED_FOR_SAVES, settingsFor, startRefresh, todaySG } from "@/lib/fares/refresh-db";
import { searchesLeft, serpApiSource } from "@/lib/fares/serpapi";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fromRow, TRIP_COLUMNS, type TripRow } from "@/lib/supabase/trips-db";
import { fetchPeople } from "@/lib/supabase/people-db";
import { fetchSettings } from "@/lib/supabase/settings-db";

export const maxDuration = 60;

/** Trips refreshed per daily run, in parallel; the rest wait for tomorrow. Keeps a run inside maxDuration. */
const PER_RUN = 3;

/**
 * GET /api/cron/refresh — Vercel Cron, daily (vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
 * Refreshes the watched trips that are due (weekly; every 3 days in the 6 weeks before departure), oldest first,
 * within the month's SerpApi allowance minus a reserve for newly added trips.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = supabaseAdmin();
  if (!admin || !process.env.SERPAPI_KEY) return NextResponse.json({ error: "not_connected" }, { status: 503 });

  const now = new Date();
  const trips = await admin.from("trips").select(`${TRIP_COLUMNS}, owner`).eq("status", "watching").returns<(TripRow & { owner: string })[]>();
  if (trips.error) return NextResponse.json({ error: trips.error.message }, { status: 500 });
  const runs = await admin.from("fare_refreshes").select("trip_id, started_at")
    .gt("started_at", new Date(now.getTime() - 2 * 86_400_000).toISOString())
    .order("started_at", { ascending: false }).returns<{ trip_id: string; started_at: string }[]>();
  if (runs.error) return NextResponse.json({ error: runs.error.message }, { status: 500 });
  const lastStart = new Map<string, string>();
  for (const r of runs.data) if (!lastStart.has(r.trip_id)) lastStart.set(r.trip_id, r.started_at);

  const due = trips.data
    .map((r) => ({ trip: fromRow(r), owner: r.owner }))
    .filter(({ trip }) => isDue(trip, lastStart.get(trip.id), now))
    .sort((a, b) => (a.trip.fetchedAt ?? "").localeCompare(b.trip.fetchedAt ?? ""))
    .slice(0, PER_RUN);
  if (!due.length) return NextResponse.json({ watching: trips.data.length, refreshed: [] });

  let left: number;
  try {
    left = await searchesLeft();
  } catch (e) {
    return NextResponse.json({ error: `SerpApi account check failed: ${e instanceof Error ? e.message : e}` }, { status: 502 });
  }
  const allowance = pooledAllowance(left - RESERVED_FOR_SAVES);
  const today = todaySG(now);

  const refreshed = await Promise.all(due.map(async ({ trip, owner }) => {
    try {
      const settings = await settingsFor(admin, owner, (await fetchSettings(admin, owner))?.settings ?? DEFAULT_SETTINGS);
      const people = await fetchPeople(admin, owner);
      const run = await startRefresh(admin, trip, "scheduled");
      if (!run.started) return { trip: trip.id, status: "already running" };
      return { trip: trip.id, status: await executeRefresh(admin, run.id, trip, settings, people, { source: serpApiSource(), today, allowance }) };
    } catch (e) {
      return { trip: trip.id, status: "error", error: e instanceof Error ? e.message : String(e) };
    }
  }));
  return NextResponse.json({ watching: trips.data.length, searchesLeft: left, refreshed });
}
