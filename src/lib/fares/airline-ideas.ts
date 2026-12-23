import { AIRLINES, airlineKey, isAllowed, sharedAlliance, type AirlineIdea } from "@/lib/domain";
import type { Itinerary } from "./source";

/** Rows on the trip's "Turn on any of these" list. */
const MAX_IDEAS = 6;

/**
 * Which airlines to turn on to reach a place none of the person's airlines fly to (D-021), from a search with no
 * airline filter. One row per set of airlines that completes a journey with the ones already on, at its lowest fare.
 * A set isn't listed when part of it is enough: with British Airways alone, "British Airways and Qatar" adds nothing.
 * `unlisted` names the airlines on the other journeys that the app doesn't offer.
 */
export function airlineIdeas(its: Itinerary[], allowlist: string[]): { ideas: AirlineIdea[]; unlisted: string[] } {
  const bySet = new Map<string, AirlineIdea>();
  const unlisted = new Set<string>();
  for (const it of its) {
    const strangers = it.segments.filter((s) => !(s.operating in AIRLINES));
    strangers.forEach((s) => unlisted.add(s.operating.startsWith("?") ? s.operating.slice(1) : s.airline ?? s.operating));
    if (strangers.length) continue;
    const flying = [...new Set(it.segments.map((s) => airlineKey(s.operating)))];
    const codes = flying.filter((c) => !isAllowed(c, allowlist));
    const key = [...codes].sort().join();
    const had = bySet.get(key);
    if (!codes.length || (had && had.price <= it.priceSgd)) continue;
    bySet.set(key, { codes, with: flying.filter((c) => !codes.includes(c)), alliance: sharedAlliance(it.segments), price: it.priceSgd, stops: it.stops });
  }
  const all = [...bySet.values()];
  const ideas = all
    .filter((a) => !all.some((b) => b !== a && b.codes.length < a.codes.length && b.codes.every((c) => a.codes.includes(c))))
    .sort((a, b) => a.codes.length - b.codes.length || a.price - b.price)
    .slice(0, MAX_IDEAS);
  return { ideas, unlisted: [...unlisted] };
}
