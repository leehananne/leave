import { ago, dayWord, fmtRange, num, partyOf, rank, sgd, type Person, type RankedWindow, type Settings } from "@/lib/domain";
import { isWatched } from "@/lib/data/bookings";
import type { Trip, Update } from "@/lib/data/types";
import { withFares, type FareRow } from "@/lib/supabase/trips-db";

/** A finished fare check (`fare_refreshes`). */
export interface FareCheck {
  id: string;
  trip_id: string;
  status: "done" | "failed";
  search_key: string;
  finished_at: string;
  error: string | null;
}

/** A row of `fare_history` (migration 0009): one priced window, with the check it came from. */
export type HistoryRow = FareRow & { refresh_id: string };

/** The smallest fall worth telling: fares move a few dollars every day. */
export const DROP_SHARE = 0.05;

/**
 * What the fare checks found, newest first. Each check is compared with the one before it for the same search, both
 * ranked with today's settings, so changing a setting or editing the trip never shows up as news. One update a check:
 * a new No.1 says more than a price drop. A failure shows only while it's the latest thing that happened, dated from
 * the first of the run of failures so it doesn't come back as new every day.
 */
export function updatesFor(trips: Trip[], checks: FareCheck[], fares: HistoryRow[], settings: Settings, others: Person[], now: Date): Update[] {
  const byCheck = new Map<string, HistoryRow[]>();
  for (const f of fares) byCheck.set(f.refresh_id, [...(byCheck.get(f.refresh_id) ?? []), f]);

  return trips.filter(isWatched).flatMap((trip) => {
    const party = partyOf(trip, others);
    const mine = checks.filter((c) => c.trip_id === trip.id).sort((a, b) => a.finished_at.localeCompare(b.finished_at));
    const done = mine.filter((c) => c.status === "done")
      .map((c) => ({ check: c, ...rank(withFares(trip, byCheck.get(c.id) ?? []).priced, settings, party) }));

    const found = done.flatMap((cur, i) => {
      const prev = done[i - 1];
      if (!prev || prev.check.search_key !== cur.check.search_key || !cur.top.length) return [];
      return compareChecks(trip, prev, cur, party.size);
    });

    const streak = mine.slice(mine.findLastIndex((c) => c.status === "done") + 1);
    if (streak.length) {
      const why = streak.at(-1)!.error?.replace(/\.?$/, ".") ?? "The fare check failed.";
      found.push({
        id: streak[0].id, kind: "failed", tripId: trip.id, at: streak[0].finished_at,
        title: `Couldn't check ${trip.name} prices`,
        body: `${why}${trip.fetchedAt ? ` Prices are from ${ago(trip.fetchedAt, now)}.` : ""}`,
      });
    }
    return found;
  }).sort((a, b) => b.at.localeCompare(a.at));
}

interface Ranked {
  check: FareCheck;
  top: RankedWindow[];
  all: RankedWindow[];
}

function compareChecks(trip: Trip, prev: Ranked, cur: Ranked, people: number): Update[] {
  const base = { id: cur.check.id, tripId: trip.id, at: cur.check.finished_at };
  const [lead] = cur.top;
  const forAll = people > 1 ? ` for ${people}` : "";
  const says = (w: RankedWindow) => `${fmtRange(w.depart, w.ret)}: ${sgd(w.price)}${forAll}, ${num(w.leave.leaveDays)} leave ${dayWord(w.leave.leaveDays)}.`;

  if (!prev.top.length) return [{ ...base, kind: "first-prices", title: `Prices are in for ${trip.name}`, body: says(lead), good: lead.signal === "good" }];
  const old = prev.top[0];
  if (lead.key !== old.key) {
    return [{ ...base, kind: "new-leader", title: `New No.1 for ${trip.name}`, body: `${says(lead)} It was ${fmtRange(old.depart, old.ret)}.`, good: lead.signal === "good" }];
  }

  const drops = cur.top.flatMap((w) => {
    const before = prev.all.find((p) => p.key === w.key);
    const by = before ? before.price - w.price : 0;
    return before && by >= before.price * DROP_SHARE ? [{ w, by }] : [];
  }).sort((a, b) => b.by - a.by);
  if (!drops.length) return [];
  const { w, by } = drops[0];
  return [{ ...base, kind: "price-drop", ...(w.rank === 1 && { cheaper: by }), title: `${trip.name} is ${sgd(by)} cheaper`, body: `No.${w.rank}, ${says(w)} Compared with the last check.`, good: w.signal === "good" }];
}

/** How much cheaper a trip's No.1 got at its latest check: the same figure as on Updates. Gone once a later check finds no drop. */
export const cheaperNow = (trip: Pick<Trip, "id" | "fetchedAt">, updates: Update[]): number | undefined =>
  updates.find((u) => u.tripId === trip.id && u.cheaper && trip.fetchedAt && Math.abs(Date.parse(u.at) - Date.parse(trip.fetchedAt)) < 3_600_000)?.cheaper;

/** Whether an update came in after the person last looked. */
export const isUnread = (u: Update, seenAt: string | null) => !seenAt || new Date(u.at).getTime() > new Date(seenAt).getTime();
