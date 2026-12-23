import { addDays, diffDays, monthShort, toDate, type ISODate } from "@/lib/domain";
import { SALE_HORIZON_DAYS } from "@/lib/fares/serpapi";
import { airportsFor, bestSeason, findPlace, type Place } from "./places";
import type { Activity, Trip } from "./types";

/** Days between today and the first departure we search, so there's time to book. */
export const LEAD_DAYS = 2;
export const MIN_LENGTH = 2;
export const MAX_LENGTH = 21;

/** What the add-trip form collects, or the chat intake works out. */
export interface TripInput {
  dest: string;
  /** The place when it's already known (from the chat, or a saved trip outside the built-in list); `dest` is then just the name. */
  place?: Place;
  /** City labels picked from the destination's list. */
  picked: string[];
  activity: Activity;
  when: "best" | "months" | "dates";
  /** 1–12, used when `when` is "months". */
  months: number[];
  /** First day away and last day back, used when `when` is "dates". */
  dates?: { from: ISODate; to: ISODate };
  min: number;
  max: number;
}

/** A trip ready to save: the `trips` row without owner, origin and refresh state. */
export interface TripDraft {
  name: string;
  countryCode: string;
  localName?: string;
  airports: string[];
  activity: Activity;
  lengths: number[];
  /** First departure date searched. */
  earliest: ISODate;
  /** Last day of the trip (return), so a trip leaving late in the last month still fits. */
  latest: ISODate;
  /** Departure months, 1–12, in the order they come up from today. */
  months: number[];
  /** Set when the person asked for them in the chat; otherwise the trip keeps its own, or takes the defaults. */
  cabin?: Trip["cabin"];
  maxStops?: number;
  maxLeave?: number;
}

export type DraftResult =
  | { ok: true; draft: TripDraft }
  | { ok: false; field: "dest" | "airports" | "months" | "length"; error: string };

export interface Span {
  earliest: ISODate;
  latest: ISODate;
  /** Last departure date searched. */
  lastDepart: ISODate;
  months: number[];
}

const monthStart = (y: number, m: number): ISODate => `${y}-${String(m).padStart(2, "0")}-01`;
const monthEnd = (y: number, m: number): ISODate => addDays(m === 12 ? monthStart(y + 1, 1) : monthStart(y, m + 1), -1);

/** Months grouped into runs of consecutive months, wrapping the year: [12, 1, 2, 6] → [[6], [12, 1, 2]]. */
function runsOf(months: number[]): number[][] {
  const set = [...new Set(months)].sort((a, b) => a - b);
  if (set.length === 12) return [set];
  const runs: number[][] = [];
  for (const m of set) {
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1] === m - 1) run.push(m);
    else runs.push([m]);
  }
  // Join a run ending in December with one starting in January.
  if (runs.length > 1 && runs[0][0] === 1 && runs[runs.length - 1].at(-1) === 12) runs[runs.length - 1].push(...runs.shift()!);
  return runs;
}

/**
 * The dates to search for departure `months`. Each run of consecutive months (a season) is searched once: either the
 * one under way or the next one, whichever has more departure days on sale (LEAD_DAYS out to the sale horizon). So on
 * 16 Dec, Oct–Dec foliage means Oct–Nov next year, not the last fortnight of this December; Dec–Jan means this one.
 * Returns run up to `maxLength − 1` days past the last departure month, within the horizon.
 */
export function searchSpan(months: number[], maxLength: number, today: ISODate): Span | undefined {
  const t = toDate(today);
  const soonest = addDays(today, LEAD_DAYS);
  const horizon = addDays(today, SALE_HORIZON_DAYS);
  const min = (a: ISODate, b: ISODate) => (a < b ? a : b), max = (a: ISODate, b: ISODate) => (a > b ? a : b);

  const picks = runsOf(months).map((run) => {
    const first = run[0], last = run[run.length - 1], wraps = last < first;
    // Occurrences starting last year, this year and next year; keep the one with the most days on sale.
    const options = [-1, 0, 1].map((dy) => {
      const y = t.getUTCFullYear() + dy;
      const start = monthStart(y, first), end = monthEnd(wraps ? y + 1 : y, last);
      const from = max(start, soonest), to = min(end, horizon);
      const days = from <= to ? diffDays(from, to) + 1 : 0;
      return { from, to, end, days, months: run };
    });
    return options.reduce((best, o) => (o.days > best.days ? o : best));
  }).filter((p) => p.days > 0);
  if (picks.length === 0) return undefined;

  picks.sort((a, b) => (a.from < b.from ? -1 : 1));
  const earliest = picks[0].from;
  const lastDepart = picks.reduce((a, p) => max(a, p.to), picks[0].to);
  const lastEnd = picks.reduce((a, p) => max(a, p.end), picks[0].end);
  const latest = min(addDays(lastEnd, maxLength - 1), horizon);
  return { earliest, latest, lastDepart, months: picks.flatMap((p) => p.months) };
}

/** "Oct–Dec", or "Feb, Oct" when the months aren't consecutive. Months in the order they come up. */
export function monthsLabel(months: number[]): string {
  if (months.length === 0) return "";
  const consecutive = months.every((m, i) => i === 0 || m === (months[i - 1] % 12) + 1);
  if (months.length > 2 && consecutive) return `${monthShort(months[0] - 1)}–${monthShort(months[months.length - 1] - 1)}`;
  return months.map((m) => monthShort(m - 1)).join(", ");
}

/** The dates to search when the person gave a first day away and a last day back, trimmed to what's on sale. */
function datesSpan({ from, to }: { from: ISODate; to: ISODate }, min: number, max: number, today: ISODate): Span | string {
  const soonest = addDays(today, LEAD_DAYS), horizon = addDays(today, SALE_HORIZON_DAYS);
  if (from > horizon) return "Those dates are too far ahead: airlines sell about 11 months out.";
  const earliest = from > soonest ? from : soonest, latest = to < horizon ? to : horizon;
  if (addDays(earliest, max - 1) > latest) return `A ${max}-day trip doesn't fit between those dates.`;
  const lastDepart = addDays(latest, 1 - min);
  const months: number[] = [];
  for (let d = earliest; d <= lastDepart; d = addDays(d, 1)) {
    const m = toDate(d).getUTCMonth() + 1;
    if (!months.includes(m)) months.push(m);
  }
  return { earliest, latest, lastDepart, months };
}

/** What "Best season" means for this destination and activity, as one sentence; undefined when there's no data. */
export function seasonHint(dest: string | Place, activity: Activity, maxLength: number, today: ISODate): string | undefined {
  const place = typeof dest === "string" ? findPlace(dest)?.place : dest;
  if (!place) return undefined;
  const season = bestSeason(activity, place.countryCode);
  if (!season) return undefined;
  const span = searchSpan(season.months, maxLength, today);
  if (!span) return undefined;
  const year = toDate(span.lastDepart).getUTCFullYear();
  return `${season.note ?? `${place.name} is usually best for this in ${monthsLabel(span.months)}.`} I'll look at departures across ${monthsLabel(span.months)} ${year}.`;
}

/** Checks the form and turns it into a trip to save, or says what's missing. */
export function draftTrip(input: TripInput, today: ISODate): DraftResult {
  const match = input.place ? { place: input.place, name: input.dest } : findPlace(input.dest);
  if (!match) {
    return input.dest.trim()
      ? { ok: false, field: "dest", error: `I don't know "${input.dest.trim()}" yet. Try a country or city, like Japan or Seoul, or use chat.` }
      : { ok: false, field: "dest", error: "Where to? Type a country or city." };
  }
  const airports = airportsFor(match.place, input.picked);
  if (airports.length === 0) return { ok: false, field: "airports", error: "Pick at least one city to fly into." };

  const min = Math.round(input.min), max = Math.round(input.max);
  if (!(min >= MIN_LENGTH && max <= MAX_LENGTH && min <= max)) {
    return { ok: false, field: "length", error: `Trip length must be ${MIN_LENGTH}–${MAX_LENGTH} days.` };
  }

  let span: Span | undefined;
  if (input.when === "dates") {
    if (!input.dates) return { ok: false, field: "months", error: "Pick the dates you could go." };
    const s = datesSpan(input.dates, min, max, today);
    if (typeof s === "string") return { ok: false, field: "months", error: s };
    span = s;
  } else if (input.when === "best") {
    const season = bestSeason(input.activity, match.place.countryCode);
    if (!season) {
      return { ok: false, field: "months", error: `I don't have season data for this in ${match.place.name} yet. Pick the months you'd go.` };
    }
    span = searchSpan(season.months, max, today);
  } else {
    const months = [...new Set(input.months)].filter((m) => m >= 1 && m <= 12);
    if (months.length === 0) return { ok: false, field: "months", error: "Pick at least one month." };
    span = searchSpan(months, max, today);
  }
  if (!span) return { ok: false, field: "months", error: "Those months are too far ahead: airlines sell about 11 months out." };

  return {
    ok: true,
    draft: {
      name: match.name,
      countryCode: match.place.countryCode,
      localName: match.place.localName,
      airports,
      activity: input.activity,
      lengths: Array.from({ length: max - min + 1 }, (_, i) => min + i),
      earliest: span.earliest,
      latest: span.latest,
      months: span.months,
    },
  };
}
