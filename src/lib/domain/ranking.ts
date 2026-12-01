import { diffDays, type ISODate } from "./dates";
import { countLeave, type LeaveResult } from "./leave";
import type { Settings } from "./settings";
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
  bagsExtra?: boolean;
  /** Season fit S ∈ [0,1]: mean daily score from the season table. */
  season: number;
  seasonNote: string;
  priceLevel?: PriceLevel;
  history?: PricePoint[];
}

export interface CostComponents {
  price: number;
  leave: number;
  season: number;
  stops: number;
  duration: number;
}

export interface RankedWindow extends PricedWindow {
  key: string;
  rank: number;
  leave: LeaveResult;
  components: CostComponents;
  cost: number;
  dominated: boolean;
  archetypes: Archetype[];
  signal: Signal;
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
  return countLeave(w.depart, w.ret, {
    departurePolicy: s.departurePolicy,
    returnPolicy: s.returnPolicy,
    saturdayPolicy: s.saturdayPolicy,
    inLieuDates: s.inLieuDates,
    departTime: w.departTime,
  });
}

/** cost(w) = P + λ·L + μ·(1−S) + ρ·stops + τ·max(0, hours − best_hours)   (ranking-algorithm.md §4) */
export function costOf(w: PricedWindow, leaveDays: number, bestHours: number, s: Settings): CostComponents {
  return {
    price: totalPrice(w),
    leave: s.lambda * leaveDays,
    season: s.mu * (1 - w.season),
    stops: s.rho * w.stops,
    duration: s.tau * Math.max(0, w.flightMinutes / 60 - bestHours),
  };
}

export const sumCost = (c: CostComponents) => c.price + c.leave + c.season + c.stops + c.duration;

function dominates(a: RankedWindow, b: RankedWindow): boolean {
  const av = [totalPrice(a), a.leave.leaveDays, 1 - a.season];
  const bv = [totalPrice(b), b.leave.leaveDays, 1 - b.season];
  return av.every((x, i) => x <= bv[i]) && av.some((x, i) => x < bv[i]);
}

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Good price: low level, or ≥10% below the window's 30-day median (ranking-algorithm.md §7). */
export function bookingSignal(w: PricedWindow): Signal {
  const hist = (w.history ?? []).map((p) => p.price);
  const med = median(hist);
  if (w.priceLevel === "low" || (hist.length >= 3 && w.price <= med * 0.9)) return "good";
  if (w.priceLevel === "high") return "high";
  return "typical";
}

/** Snapshot older than the refresh window → stale. */
export function isStale(fetchedAt: string, now: Date, hours = 48): boolean {
  return now.getTime() - new Date(fetchedAt).getTime() > hours * 3_600_000;
}

/**
 * Deterministic ranking: score → Pareto filter → diversified top 3 → archetype tags.
 * Invariant to input order (ties broken by date).
 */
export function rank(windows: PricedWindow[], s: Settings): Ranking {
  if (!windows.length) return { top: [], all: [], survivors: [] };
  const bestHours = Math.min(...windows.map((w) => w.flightMinutes / 60));

  const all: RankedWindow[] = windows
    .map((w) => {
      const leave = leaveFor(w, s);
      const components = costOf(w, leave.leaveDays, bestHours, s);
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

  for (const w of all) w.dominated = all.some((o) => o !== w && dominates(o, w));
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
  const deltas = Object.fromEntries(keys.map((k) => [k, b.components[k] - a.components[k]])) as unknown as CostComponents;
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
