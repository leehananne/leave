import {
  addDays, diffDays, monthShort, nameList, partyProblem, SCHOOL_CALENDAR_UNTIL, seatsFor, toDate, vacationsOf, wants, windowsFor,
  type ISODate, type Person,
} from "@/lib/domain";
import { SALE_HORIZON_DAYS } from "@/lib/fares/serpapi";
import { goalsOf } from "./goals";
import { airportsFor, findPlace, type Place } from "./places";
import { bestMonths, noSeason, seasonWords } from "./season";
import type { Activity, Trip } from "./types";

/** Days between today and the first departure we search, so there's time to book. */
export const LEAD_DAYS = 2;
/** Fewer departure days than this left in a season, and the person means the next one. */
const SEASON_TAIL = 7;
export const MIN_LENGTH = 2;
export const MAX_LENGTH = 21;

/** What the add-trip form collects, or the chat intake works out. */
export interface TripInput {
  dest: string;
  /** The place when it's already known (from the chat, or a saved trip outside the built-in list); `dest` is then just the name. */
  place?: Place;
  /** City labels picked from the destination's list. */
  picked: string[];
  /** The main goal, and any others (D-030). */
  activity: Activity;
  alsoFor?: Activity[];
  when: "best" | "months" | "dates";
  /** 1–12, used when `when` is "months". */
  months: number[];
  /** First day away and last day back, used when `when` is "dates". */
  dates?: { from: ISODate; to: ISODate };
  min: number;
  max: number;
  /** Who's going besides the person themselves. */
  people?: Person[];
}

/** A trip ready to save: the `trips` row without owner, origin and refresh state. */
export interface TripDraft {
  name: string;
  countryCode: string;
  localName?: string;
  airports: string[];
  activity: Activity;
  alsoFor?: Activity[];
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
  /** Ids of the people going besides the person themselves. Unset keeps the ones the trip has. */
  people?: string[];
}

export type DraftResult =
  | { ok: true; draft: TripDraft }
  | { ok: false; field: "dest" | "people" | "activity" | "airports" | "months" | "length"; error: string };

export interface Span {
  earliest: ISODate;
  latest: ISODate;
  /** Last departure date on sale so far. */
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
 * With under a week left (SEASON_TAIL), it's the next one even if none of it is on sale yet: "Dec" on 25 Dec is next December.
 * `latest` leaves room for a trip departing on the last day of the last month, even past the horizon: the fare job
 * searches what's on sale each time, so later dates join as airlines open them (D-027). `lastDepart` is what's on sale now; before
 * `earliest` when nothing is.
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
      return { start, from, to, end, days, months: run };
    });
    const best = options.reduce((b, o) => (o.days > b.days ? o : b));
    return best.days < SEASON_TAIL ? options.find((o) => o.start > today) ?? best : best;
  });
  if (picks.length === 0) return undefined;

  picks.sort((a, b) => (a.from < b.from ? -1 : 1));
  const earliest = picks[0].from;
  const lastDepart = picks.reduce((a, p) => max(a, p.to), picks[0].to);
  const lastEnd = picks.reduce((a, p) => max(a, p.end), picks[0].end);
  const latest = addDays(lastEnd, maxLength - 1);
  return { earliest, latest, lastDepart, months: picks.flatMap((p) => p.months) };
}

/** "Oct–Dec", or "Feb, Oct" when the months aren't consecutive. Months in the order they come up. */
export function monthsLabel(months: number[]): string {
  if (months.length === 0) return "";
  const consecutive = months.every((m, i) => i === 0 || m === (months[i - 1] % 12) + 1);
  if (months.length > 2 && consecutive) return `${monthShort(months[0] - 1)}–${monthShort(months[months.length - 1] - 1)}`;
  return months.map((m) => monthShort(m - 1)).join(", ");
}

/** The dates to search when the person gave a first day away and a last day back. Ones not on sale yet are kept (D-027). */
function datesSpan({ from, to }: { from: ISODate; to: ISODate }, min: number, max: number, today: ISODate): Span | string {
  const soonest = addDays(today, LEAD_DAYS), horizon = addDays(today, SALE_HORIZON_DAYS);
  if (from > horizon) return "Those dates are too far ahead: airlines sell about 11 months out.";
  const earliest = from > soonest ? from : soonest, latest = to;
  if (addDays(earliest, max - 1) > latest) return `A ${max}-day trip doesn't fit between those dates.`;
  const end = addDays(latest, 1 - min), lastDepart = end < horizon ? end : horizon;
  const months: number[] = [];
  for (let d = earliest; d <= end; d = addDays(d, 1)) {
    const m = toDate(d).getUTCMonth() + 1;
    if (!months.includes(m)) months.push(m);
  }
  return { earliest, latest, lastDepart, months };
}

const lengthsOf = (min: number, max: number) => Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i);

/** The windows that miss no school, for a trip with someone who only goes in the holidays. */
const schoolWindows = (span: Span, min: number, max: number) => windowsFor({ ...span, lengths: lengthsOf(min, max), schoolHolidays: true });

/** Why no window misses no school. */
const noSchoolWindows = (span: Span): string =>
  span.earliest > SCHOOL_CALENDAR_UNTIL
    ? `School holidays are only published up to ${toDate(SCHOOL_CALENDAR_UNTIL).getUTCFullYear()}. Pick earlier dates.`
    : `No school holidays fit in ${monthsLabel(span.months)}. Pick other months, or a shorter trip.`;

const inWords = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** What going with these people does to the dates, as a sentence; undefined when it does nothing. */
function peopleHint(people: Person[], span: Span, min: number, max: number): string | undefined {
  const school = people.filter((p) => wants(p, "schoolHolidays")), mild = people.filter((p) => wants(p, "mildMonths"));
  if (school.length) {
    const windows = schoolWindows(span, min, max);
    if (!windows.length) return noSchoolWindows(span);
    const names = vacationsOf(windows);
    return `Only ${names.length ? `the ${inWords(names)} school holidays` : "long weekends"}, so ${nameList(school)} won't miss class.`;
  }
  return mild.length ? `Searches ${monthsLabel(span.months)}, with milder dates ranked higher for ${nameList(mild)}.` : undefined;
}

/** A place with only the cities picked. */
const pickedOf = (place: Place, picked: string[]): Place => ({ ...place, cities: place.cities.filter((c) => picked.includes(c.label)) });

/** "Dec 2027 isn't on sale yet. Prices start around 5 Jan.", when none of what's searched is. */
function notOnSale(span: Span): string | undefined {
  if (span.lastDepart >= span.earliest) return undefined;
  return `${monthShort(toDate(span.earliest).getUTCMonth())} ${toDate(span.earliest).getUTCFullYear()} isn't on sale yet. Prices start around ${shortDate(addDays(span.earliest, -SALE_HORIZON_DAYS))}.`;
}

const shortDate = (d: ISODate) => `${toDate(d).getUTCDate()} ${monthShort(toDate(d).getUTCMonth())}`;

/**
 * What the dates mean for this trip, in a few short sentences: when it's at its best, then what whoever's going changes,
 * or else how much of it is on sale. Undefined when there's no season data. A `Place` has only the cities picked.
 */
export function seasonHint(dest: string | Place, goals: Activity | Activity[], maxLength: number, today: ISODate, people: Person[] = [], minLength = maxLength): string | undefined {
  const match = typeof dest === "string" ? findPlace(dest) : undefined;
  const place = typeof dest === "string" ? match && pickedOf(match.place, match.preselect) : dest;
  const months = place && bestMonths(goals, place.cities.flatMap((c) => c.codes));
  const span = months && searchSpan(months, maxLength, today);
  if (!place || !span) return undefined;
  const dates = span.lastDepart === addDays(today, SALE_HORIZON_DAYS)
    ? `Flights are on sale up to ${shortDate(span.lastDepart)} so far.`
    : [goals].flat().join() === "foliage" && `Searches departures in ${monthsLabel(span.months)} ${toDate(span.lastDepart).getUTCFullYear()}.`;
  return [seasonWords(goals, place), notOnSale(span) ?? peopleHint(people, span, minLength, maxLength) ?? dates].filter(Boolean).join(" ");
}

/** The same for months the person picked: only worth saying when they aren't on sale yet, or someone going changes what's searched or how it ranks. */
export function monthsHint(months: number[], maxLength: number, today: ISODate, people: Person[], minLength = maxLength): string | undefined {
  const span = months.length ? searchSpan(months, maxLength, today) : undefined;
  return span && (notOnSale(span) ?? peopleHint(people, span, minLength, maxLength));
}

/** Checks the form and turns it into a trip to save, or says what's missing. */
export function draftTrip(input: TripInput, today: ISODate): DraftResult {
  const match = input.place ? { place: input.place, name: input.dest } : findPlace(input.dest);
  if (!match) {
    return input.dest.trim()
      ? { ok: false, field: "dest", error: `I don't know "${input.dest.trim()}" yet. Try a country or city, like Japan or Seoul, or use chat.` }
      : { ok: false, field: "dest", error: "Where to? Type a country or city." };
  }
  const problem = input.people && partyProblem(seatsFor(input.people));
  if (problem) return { ok: false, field: "people", error: problem };
  const airports = airportsFor(match.place, input.picked);
  if (airports.length === 0) return { ok: false, field: "airports", error: "Pick at least one city to fly into." };

  const min = Math.round(input.min), max = Math.round(input.max);
  if (!(min >= MIN_LENGTH && max <= MAX_LENGTH && min <= max)) {
    return { ok: false, field: "length", error: `Trip length must be ${MIN_LENGTH}–${MAX_LENGTH} days.` };
  }

  const goals = goalsOf(input);
  let span: Span | undefined;
  if (input.when === "dates") {
    if (!input.dates) return { ok: false, field: "months", error: "Pick the dates you could go." };
    const s = datesSpan(input.dates, min, max, today);
    if (typeof s === "string") return { ok: false, field: "months", error: s };
    span = s;
  } else if (input.when === "best") {
    const months = bestMonths(goals, airports);
    if (!months) return { ok: false, field: "months", error: noSeason(goals, pickedOf(match.place, input.picked)) };
    span = searchSpan(months, max, today);
  } else {
    const months = [...new Set(input.months)].filter((m) => m >= 1 && m <= 12);
    if (months.length === 0) return { ok: false, field: "months", error: "Pick at least one month." };
    span = searchSpan(months, max, today);
  }
  if (!span) return { ok: false, field: "months", error: "Those months are too far ahead: airlines sell about 11 months out." };
  if (input.people?.some((p) => wants(p, "schoolHolidays")) && !schoolWindows(span, min, max).length) {
    return { ok: false, field: "months", error: noSchoolWindows(span) };
  }

  return {
    ok: true,
    draft: {
      name: match.name,
      countryCode: match.place.countryCode,
      localName: match.place.localName,
      airports,
      activity: input.activity,
      ...(goals.length > 1 && { alsoFor: goals.slice(1) }),
      lengths: lengthsOf(min, max),
      earliest: span.earliest,
      latest: span.latest,
      months: span.months,
      ...(input.people && { people: input.people.map((p) => p.id) }),
    },
  };
}
