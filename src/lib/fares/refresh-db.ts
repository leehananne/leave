import type { SupabaseClient } from "@supabase/supabase-js";
import { leaveFor, partyOf, type ISODate, type Person, type Settings } from "@/lib/domain";
import { afterBookings } from "@/lib/data/bookings";
import type { Trip } from "@/lib/data/types";
import { fromRow, searchKey, TRIP_COLUMNS, type TripRow } from "@/lib/supabase/trips-db";

export { searchKey };
import { planRefresh, priceOne, runRefresh, type PricedDetail, type RefreshOutcome } from "./refresh";
import { searchesLeft } from "./serpapi";
import type { FareSource } from "./source";

/**
 * The fare job's database side (migration 0006, D-017). Runs on the server with the secret key, which bypasses
 * row-level security, so every query names its trip. The route handlers decide who may start a run.
 */

export type RefreshReason = "saved" | "scheduled" | "manual";
export type RefreshStage = "screening" | "pricing" | "ranking" | "done";
export type RefreshStatus = "running" | "done" | "failed" | "superseded";

/** Today in Singapore, where the trips start. */
export const todaySG = (now = new Date()): ISODate => new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);

/** Searches the daily cron leaves untouched, so adding a trip can still be priced late in the month. */
export const RESERVED_FOR_SAVES = 15;

const pausedMessage = (left: number, needed: number) =>
  `Fare checks are paused: ${left} searches are left this month and this trip needs up to ${needed}. They resume when the allowance renews.`;

/**
 * Asks SerpApi's (free) Account API before each run. If that call fails, the run goes ahead: SerpApi refuses
 * searches past the allowance anyway, and the run then fails with that message.
 */
export const accountAllowance = (lookup = () => searchesLeft()) => async (needed: number) => {
  try {
    const left = await lookup();
    return left < needed ? pausedMessage(left, needed) : null;
  } catch (e) {
    console.warn("SerpApi account check failed; running anyway:", e);
    return null;
  }
};

/** One search the person asked for (D-035). It leaves the same reserve as the cron, so new trips can still be priced. */
export const oneCheckAllowed = async (lookup = () => searchesLeft()): Promise<string | null> => {
  const left = await lookup().catch(() => Infinity);
  return left > RESERVED_FOR_SAVES ? null : "This month's searches are nearly used up, so the rest are kept for new trips.";
};

/** One allowance shared by the cron's parallel runs, so together they can't overspend. */
export const pooledAllowance = (left: number) => (needed: number) => {
  if (left < needed) return pausedMessage(Math.max(0, left), needed);
  left -= needed;
  return null;
};

/** A run still "running" after this long was cut off (the function timed out) and is marked failed. */
export const RUN_TIMEOUT_MS = 5 * 60_000;

export async function loadTrip(sb: SupabaseClient, id: string): Promise<{ trip: Trip; owner: string } | null> {
  const { data, error } = await sb.from("trips").select(`${TRIP_COLUMNS}, owner`).eq("id", id).maybeSingle<TripRow & { owner: string }>();
  if (error) throw error;
  return data ? { trip: fromRow(data), owner: data.owner } : null;
}

/** The settings to rank a trip with: special leave the owner's booked trips have used is no longer there for it (D-025). */
export async function settingsFor(sb: SupabaseClient, owner: string, settings: Settings): Promise<Settings> {
  if (!settings.extraDaysOff.some((e) => e.kind === "special")) return settings;
  const { data, error } = await sb.from("trips").select(TRIP_COLUMNS).eq("owner", owner).eq("status", "booked").returns<TripRow[]>();
  if (error) throw error;
  return afterBookings(settings, data.map(fromRow));
}

/** Starts a run for the trip, or returns the one already running (a second tap, or the cron overlapping a save). */
export async function startRefresh(sb: SupabaseClient, trip: Trip, reason: RefreshReason): Promise<{ id: string; started: boolean }> {
  const cutoff = new Date(Date.now() - RUN_TIMEOUT_MS).toISOString();
  await sb.from("fare_refreshes")
    .update({ status: "failed", error: "Timed out", finished_at: new Date().toISOString() })
    .eq("trip_id", trip.id).eq("status", "running").lt("started_at", cutoff);
  const running = await sb.from("fare_refreshes").select("id").eq("trip_id", trip.id).eq("status", "running").limit(1).maybeSingle<{ id: string }>();
  if (running.error) throw running.error;
  if (running.data) return { id: running.data.id, started: false };
  const { data, error } = await sb.from("fare_refreshes")
    .insert({ trip_id: trip.id, reason, search_key: searchKey(trip) })
    .select("id").single<{ id: string }>();
  if (error) throw error;
  return { id: data.id, started: true };
}

export interface RefreshDeps {
  source: FareSource & { searches: number };
  today: ISODate;
  /** Returns why the run can't spend `needed` searches (the monthly allowance), or null to go ahead. */
  allowance?: (needed: number) => Promise<string | null> | string | null;
}

/** Runs one refresh to the end. Never throws: a failure is recorded on the run and the trip, and the last good prices stay. */
export async function executeRefresh(sb: SupabaseClient, refreshId: string, trip: Trip, settings: Settings, people: Person[], deps: RefreshDeps): Promise<RefreshStatus> {
  const run = async (fields: Record<string, unknown>) => check(await sb.from("fare_refreshes").update(fields).eq("id", refreshId));
  try {
    const plan = planRefresh(trip, deps.today);
    await run({ windows: plan.windows.length });
    const refused = plan.maxSearches > 0 && settings.allowlist.length ? await deps.allowance?.(plan.maxSearches) : null;
    if (refused) throw new Refused(refused);

    const out = await runRefresh(trip, settings, deps.source, deps.today, {
      party: partyOf(trip, people),
      onStage: (stage, c) => run({ stage, screened: c.screened, priced: c.priced ?? null, searches: deps.source.searches }),
    });

    const now = await loadTrip(sb, trip.id);
    if (!now || searchKey(now.trip) !== searchKey(trip)) {
      await run({ status: "superseded", stage: "done", finished_at: new Date().toISOString(), searches: deps.source.searches });
      return "superseded";
    }
    await save(sb, refreshId, trip, settings, out);
    await sb.from("trips").update({
      last_refresh_id: refreshId,
      fetched_at: new Date().toISOString(),
      refresh_error: null,
      no_fares_reason: out.noFaresReason ?? null,
      airline_ideas: out.airlineIdeas ?? null,
      widened_stops: out.widenedStops ?? null,
    }).eq("id", trip.id).then(check);
    await run({
      status: "done", stage: "done", finished_at: new Date().toISOString(),
      searches: deps.source.searches, screened: out.screened.length, priced: out.priced.length,
    });
    return "done";
  } catch (e) {
    const message = describe(e);
    console.error(`fare refresh ${refreshId} failed:`, e);
    await sb.from("fare_refreshes").update({ status: "failed", error: message, finished_at: new Date().toISOString(), searches: deps.source.searches }).eq("id", refreshId);
    await sb.from("trips").update({ refresh_error: message }).eq("id", trip.id);
    return "failed";
  }
}

/**
 * Prices one set of dates and adds it to the trip's latest finished run, so it's ranked with the rest until the next run
 * replaces them all (D-035). False when none of the person's airlines fly it. Throws when it can't be checked.
 */
export async function checkDates(sb: SupabaseClient, trip: Trip, w: { depart: ISODate; ret: ISODate }, settings: Settings, people: Person[], source: Pick<FareSource, "price">): Promise<boolean> {
  const found = await priceOne(trip, w, settings, source, partyOf(trip, people));
  if (!found) return false;
  // Read again: a run may have finished, or the trip been edited, while the search was out.
  const { data: now, error } = await sb.from("trips").select(`${TRIP_COLUMNS}, last_refresh_id`).eq("id", trip.id).maybeSingle<TripRow & { last_refresh_id: string | null }>();
  if (error) throw error;
  if (!now?.last_refresh_id || searchKey(fromRow(now)) !== searchKey(trip)) throw new Error("The trip changed while its price was being checked. Try again.");
  const windowId = await saveWindows(sb, trip, settings, [found.window]);
  const id = windowId(w.depart, w.ret);
  // Replaces an earlier check of the same dates, so a second tap can't list them twice.
  await sb.from("fare_snapshots").delete().eq("refresh_id", now.last_refresh_id).eq("window_id", id).eq("stage", "detail").then(check);
  await sb.from("fare_snapshots").insert([{ ...snapshotBase(now.last_refresh_id), window_id: id, ...detailRow(found) }], { defaultToNull: false }).then(check);
  await sb.from("trips").update({ no_fares_reason: null, airline_ideas: null }).eq("id", trip.id).then(check);
  return true;
}

const snapshotBase = (refreshId: string) => ({ refresh_id: refreshId, source: "serpapi", currency: "SGD", fx_rate: 1 });

const detailRow = ({ window: w, itinerary: it }: PricedDetail) => ({
  stage: "detail", price_native: w.price, price_sgd: w.price,
  marketing_carriers: [...new Set(it.segments.map((s) => s.marketing))],
  operating_carriers: [...new Set(it.segments.map((s) => s.operating))],
  stops: it.stops, via: it.segments.slice(0, -1).map((s) => s.to), duration_min: it.durationMin,
  price_level: it.priceLevel ?? null, depart_time: it.departTime || null, price_history: it.history ?? null,
  raw: { segments: it.segments, departureToken: it.departureToken, bookingToken: it.bookingToken },
});

/** Saves the windows with their leave, and gives back each one's id. */
async function saveWindows(sb: SupabaseClient, trip: Trip, settings: Settings, wanted: { depart: ISODate; ret: ISODate; departTime?: string }[]) {
  const rows = wanted.map((w) => {
    const leave = leaveFor(w, settings);
    return { trip_id: trip.id, depart: w.depart, return: w.ret, days_off: leave.daysOff, leave_days: leave.leaveDays, holidays_covered: leave.holidaysCovered };
  });
  const { data: windows, error } = await sb.from("windows").upsert(rows, { onConflict: "trip_id,depart,return" })
    .select("id, depart, return").returns<{ id: string; depart: string; return: string }[]>();
  if (error) throw error;
  const idOf = new Map(windows.map((w) => [`${w.depart}_${w.return}`, w.id]));
  return (depart: ISODate, ret: ISODate) => {
    const id = idOf.get(`${depart}_${ret}`);
    if (!id) throw new Error(`window ${depart}–${ret} wasn't saved`);
    return id;
  };
}

/** Windows, then snapshots tied to this run, then the top 3. */
async function save(sb: SupabaseClient, refreshId: string, trip: Trip, settings: Settings, out: RefreshOutcome) {
  const wanted = new Map<string, { depart: ISODate; ret: ISODate; departTime?: string }>();
  for (const s of out.screened) wanted.set(`${s.depart}_${s.ret}`, { depart: s.depart, ret: s.ret });
  for (const p of out.priced) wanted.set(`${p.window.depart}_${p.window.ret}`, p.window);
  if (!wanted.size) return;

  const windowId = await saveWindows(sb, trip, settings, [...wanted.values()]);

  const base = snapshotBase(refreshId);
  const snapshots = [
    ...out.screened.map((s) => ({
      ...base, window_id: windowId(s.depart, s.ret), stage: "screen", price_native: s.price, price_sgd: s.price, raw: { airport: s.airport },
      marketing_carriers: [], operating_carriers: [], via: [],
    })),
    ...out.priced.map((p) => ({ ...base, window_id: windowId(p.window.depart, p.window.ret), ...detailRow(p) })),
  ];
  // defaultToNull: false, so a column one row leaves out gets its default rather than null (PostgREST bulk insert).
  await sb.from("fare_snapshots").insert(snapshots, { defaultToNull: false }).then(check);

  if (out.ranking.top.length)
    await sb.from("rankings").insert(out.ranking.top.map((w) => ({
      trip_id: trip.id, refresh_id: refreshId, window_id: windowId(w.depart, w.ret), rank: w.rank, cost: Math.round(w.cost * 100) / 100,
      components: w.components, archetypes: w.archetypes, dominated: w.dominated,
    }))).then(check);
}

class Refused extends Error {}

const check = ({ error }: { error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
};

/** What the trip shows when a run fails. */
function describe(e: unknown): string {
  if (e instanceof Refused) return e.message;
  const msg = e instanceof Error ? e.message : String(e);
  if (/run out of searches|searches? (limit|left)|plan.*(limit|exceeded)/i.test(msg)) return "This month's fare searches are used up. Prices refresh again when the allowance renews.";
  if (/invalid api key/i.test(msg)) return "The fare search key isn't valid. Check SERPAPI_KEY.";
  return `The fare check failed (${msg.slice(0, 160)}). The last prices stay until the next check.`;
}
