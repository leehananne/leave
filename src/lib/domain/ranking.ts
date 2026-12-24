import { diffDays, type ISODate } from "./dates";
import type { Segment } from "./allowlist";
import { countLeave, type LeaveResult } from "./leave";
import { leaveOptions } from "./days-off";
import type { Party } from "./party";
import type { Settings } from "./settings";
import { harshness, WEATHER_WEIGHT, type Weather } from "./weather";
import { windowsOverlap, windowKey } from "./windows";

/** Price confidence (D-005): screening calendar → indicative; itinerary → detailed; bookable source → confirmed. */
export type Confidence = "indicative" | "detailed" | "confirmed";
export type PriceLevel = "low" | "typical" | "high";
export type Signal = "good" | "typical" | "high";
export type Archetype = "best" | "cheapest" | "leave" | "season" | "value";

export interface PricePoint {
  date: ISODate;
  price: number;
}

/** A window with its cheapest valid itinerary — the stored ranking input. */
export interface PricedWindow {
  depart: ISODate;
  ret: ISODate;
  /** Round-trip fare for everyone going. */
  price: number;
  /** Bag fee added for "bags extra" fares so they compare fairly with full-service fares (D-008). */
  bagFee?: number;
  confidence: Confidence;
  fetchedAt: string;
  confirmedAt?: string;
  departTime?: string;
  returnTime?: string;
  carrier: string;
  operatingCarrier?: string;
  stops: number;
  via?: string;
  flightMinutes: number;
  /** The flights out, for a journey worth spelling out. Unset on older prices. */
  segments?: Segment[];
  bagsExtra?: boolean;
  /** Season fit S ∈ [0,1]: the window's average day (domain-rules.md §7). */
  season: number;
  /** "In season", "Edge of season", … */
  seasonNote: string;
  /** Why: "1 week before peak colour". */
  seasonWhy?: string;
  /** "Golden Week", when the dates touch one. A note: it doesn't change the score. */
  crowds?: string;
  /** Average temperatures there over the window; unset where the climate table has no figures. */
  weather?: Weather;
  priceLevel?: PriceLevel;
  history?: PricePoint[];
}

export interface CostComponents {
  /** Average fare per person. */
  price: number;
  leave: number;
  season: number;
  /** Heat or cold; only when someone going favours milder months. */
  weather?: number;
  stops: number;
  duration: number;
}

/** Just the person: what every trip was before there were travellers, and still the default. */
export const SOLO_PARTY: Party = { size: 1, mild: [], easy: [] };

/** How much more a stop or an extra hour counts when someone going favours easier journeys. */
export const EASY_JOURNEY_FACTOR = 2;

export interface RankedWindow extends PricedWindow {
  key: string;
  rank: number;
  leave: LeaveResult;
  components: CostComponents;
  cost: number;
  dominated: boolean;
  archetypes: Archetype[];
  /** Unset when there's nothing to compare the price with. */
  signal?: Signal;
}

export interface Ranking {
  top: RankedWindow[];
  all: RankedWindow[];
  /** Windows that survive the Pareto filter, in cost order. */
  survivors: RankedWindow[];
}

export function totalPrice(w: PricedWindow): number {
  return w.price + (w.bagFee ?? 0);
}

export function leaveFor(w: Pick<PricedWindow, "depart" | "ret" | "departTime">, s: Settings): LeaveResult {
  return countLeave(w.depart, w.ret, leaveOptions(s, w.departTime));
}

/**
 * cost(w) = P/n + λ·L + μ·(1−S) + ω·H + ρ·stops + τ·max(0, hours − best_hours)   (ranking-algorithm.md §4)
 * P/n is the average fare per person, so a leave day is worth the same however many are going. ω·H (weather) applies
 * when someone favours milder months; ρ and τ double when someone favours easier journeys.
 */
export function costOf(w: PricedWindow, leaveDays: number, bestHours: number, s: Settings, party: Party = SOLO_PARTY): CostComponents {
  const ease = party.easy.length ? EASY_JOURNEY_FACTOR : 1;
  return {
    price: totalPrice(w) / party.size,
    leave: s.lambda * leaveDays,
    season: s.mu * (1 - w.season),
    ...(party.mild.length > 0 && { weather: w.weather ? WEATHER_WEIGHT * harshness(w.weather).total : 0 }),
    stops: ease * s.rho * w.stops,
    duration: ease * s.tau * Math.max(0, w.flightMinutes / 60 - bestHours),
  };
}

export const sumCost = (c: CostComponents) => c.price + c.leave + c.season + (c.weather ?? 0) + c.stops + c.duration;

/** Weather and the journey are axes only when someone going asked for them, so a direct flight isn't dropped for a cheaper one with stops. */
function dominates(a: RankedWindow, b: RankedWindow, party: Party): boolean {
  const axes = ({ components: c, ...w }: RankedWindow) =>
    [totalPrice(w), w.leave.leaveDays, 1 - w.season, c.weather ?? 0, party.easy.length ? c.stops + c.duration : 0];
  const av = axes(a), bv = axes(b);
  return av.every((x, i) => x <= bv[i]) && av.some((x, i) => x < bv[i]);
}

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Good price: low level, or ≥10% below the window's 30-day median (ranking-algorithm.md §7). Undefined without a level
 * or enough history, as in some group searches: "typical" would be a guess.
 */
export function bookingSignal(w: PricedWindow): Signal | undefined {
  const hist = (w.history ?? []).map((p) => p.price);
  const med = median(hist);
  if (w.priceLevel === "low" || (hist.length >= 3 && w.price <= med * 0.9)) return "good";
  if (w.priceLevel === "high") return "high";
  return w.priceLevel || hist.length >= 3 ? "typical" : undefined;
}

/** Snapshot older than the refresh window → stale. */
export function isStale(fetchedAt: string, now: Date, hours = 48): boolean {
  return now.getTime() - new Date(fetchedAt).getTime() > hours * 3_600_000;
}

/**
 * Deterministic ranking: score → Pareto filter → diversified top 3 → archetype tags.
 * Invariant to input order (ties broken by date).
 */
export function rank(windows: PricedWindow[], s: Settings, party: Party = SOLO_PARTY): Ranking {
  if (!windows.length) return { top: [], all: [], survivors: [] };
  const bestHours = Math.min(...windows.map((w) => w.flightMinutes / 60));

  const all: RankedWindow[] = windows
    .map((w) => {
      const leave = leaveFor(w, s);
      const components = costOf(w, leave.leaveDays, bestHours, s, party);
      return {
        ...w,
        key: windowKey({ depart: w.depart, ret: w.ret }),
        rank: 0,
        leave,
        components,
        cost: sumCost(components),
        dominated: false,
        archetypes: [] as Archetype[],
        signal: bookingSignal(w),
      };
    })
    .sort((a, b) => a.cost - b.cost || a.depart.localeCompare(b.depart) || a.ret.localeCompare(b.ret));

  for (const w of all) w.dominated = all.some((o) => o !== w && dominates(o, w, party));
  const survivors = all.filter((w) => !w.dominated);

  const pick = (pool: RankedWindow[], delta: number, top: RankedWindow[]) => {
    for (const w of pool) {
      if (top.length === 3) break;
      if (top.includes(w)) continue;
      if (top.every((t) => !windowsOverlap(w, t) && Math.abs(diffDays(t.depart, w.depart)) >= delta)) top.push(w);
    }
  };
  const top: RankedWindow[] = [];
  pick(survivors, s.diversityDays, top);
  if (top.length < 3) pick(survivors, 0, top); // relax Δ
  if (top.length < 3) pick(all, 0, top); // fall back to dominated windows (flagged by `dominated`)
  top.sort((a, b) => a.cost - b.cost);
  top.forEach((w, i) => (w.rank = i + 1));

  const minOf = (f: (w: RankedWindow) => number) => Math.min(...all.map(f));
  const best = {
    cheapest: minOf(totalPrice),
    leave: minOf((w) => w.leave.leaveDays),
    season: -minOf((w) => -w.season),
    value: -minOf((w) => -w.leave.efficiency),
  };
  for (const w of top) {
    const tags: Archetype[] = w.rank === 1 ? ["best"] : [];
    if (totalPrice(w) === best.cheapest) tags.push("cheapest");
    if (w.leave.leaveDays === best.leave) tags.push("leave");
    if (w.season === best.season) tags.push("season");
    if (w.leave.efficiency === best.value) tags.push("value");
    w.archetypes = tags;
  }
  return { top, all, survivors };
}

export interface Comparison {
  /** cost(b) − cost(a); positive when a is ahead. */
  costGap: number;
  /** Per-component b − a. */
  deltas: CostComponents;
  /** λ at which b would overtake a (null when both use the same leave). */
  flipLambda: number | null;
}

/** "Why is #1 ahead of #2?" — per-component deltas and the λ that flips them (R8). */
export function compare(a: RankedWindow, b: RankedWindow, s: Settings): Comparison {
  const keys = Object.keys(a.components) as (keyof CostComponents)[];
  const deltas = Object.fromEntries(keys.map((k) => [k, (b.components[k] ?? 0) - (a.components[k] ?? 0)])) as unknown as CostComponents;
  const dL = a.leave.leaveDays - b.leave.leaveDays;
  let flipLambda: number | null = null;
  if (dL !== 0) {
    const lam = s.lambda + (b.cost - a.cost) / dL;
    flipLambda = lam > 0 ? lam : null;
  }
  return { costGap: b.cost - a.cost, deltas, flipLambda };
}

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  best: "Best overall",
  cheapest: "Cheapest",
  leave: "Least leave",
  season: "Best season",
  value: "Best value",
};
export const SIGNAL_LABEL: Record<Signal, string> = { good: "Good price", typical: "Typical", high: "High" };
