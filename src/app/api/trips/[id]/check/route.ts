import { NextResponse } from "next/server";
import { DEFAULT_SETTINGS } from "@/lib/domain";
import { isWatched } from "@/lib/data/bookings";
import { windowsOnSale } from "@/lib/fares/refresh";
import { checkDates, loadTrip, oneCheckAllowed, settingsFor, todaySG } from "@/lib/fares/refresh-db";
import { serpApiSource } from "@/lib/fares/serpapi";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { fetchPeople } from "@/lib/supabase/people-db";
import { supabaseServer } from "@/lib/supabase/server";
import { fetchSettings } from "@/lib/supabase/settings-db";

/** One search, 1–11 s, and the saving around it. */
export const maxDuration = 30;

/**
 * POST /api/trips/{id}/check  { depart, ret }
 * "Check price" on the calendar (D-035): prices one set of the trip's dates on the person's airlines, with one search.
 * Answers { found } once it's saved; the page then reads the trip's prices again.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const fail = (status: number, message: string) => NextResponse.json({ message }, { status });
  const admin = supabaseAdmin();
  if (!AUTH_ENABLED || !admin || !process.env.SERPAPI_KEY) return fail(503, "Fare checks aren't connected on this deploy.");

  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return fail(401, "Sign in again to check prices.");

  // Read through row-level security first: only the trip's owner gets past this.
  const own = await sb.from("trips").select("id").eq("id", id).maybeSingle();
  if (own.error) return fail(500, "Couldn't read the trip. Try again.");
  const loaded = own.data && (await loadTrip(admin, id));
  if (!loaded) return fail(404, "That trip isn't there any more.");
  const { trip, owner } = loaded;
  if (!isWatched(trip)) return fail(409, "This trip is booked, so its prices aren't checked.");
  if (!trip.fetchedAt) return fail(409, "Check the whole trip's prices first.");

  const body = (await req.json().catch(() => ({}))) as { depart?: unknown; ret?: unknown };
  // Only dates the trip itself would search, so this can't be used to look up anything else.
  const w = windowsOnSale(trip, todaySG()).find((x) => x.depart === body.depart && x.ret === body.ret);
  if (!w) return fail(400, "Those dates aren't on sale, or aren't part of this trip.");

  const settings = await settingsFor(admin, owner, (await fetchSettings(sb))?.settings ?? DEFAULT_SETTINGS);
  if (!settings.allowlist.length) return fail(409, "Pick the airlines you fly first.");
  const refused = await oneCheckAllowed();
  if (refused) return fail(429, refused);
  try {
    return NextResponse.json({ found: await checkDates(admin, trip, w, settings, await fetchPeople(sb), serpApiSource()) });
  } catch (e) {
    console.error(`checking ${w.depart}–${w.ret} for trip ${id} failed:`, e);
    return fail(502, "Couldn't check that price. Try again in a minute.");
  }
}
