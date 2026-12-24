import { eachDay, monthShort, type ISODate, type Segment, type Weather } from "@/lib/domain";
import { climateOn, onDay, weatherFor, type ClimateDay } from "./climate";
import { goalsOf } from "./goals";
import { searchPoints } from "./metros";
import { CROWDS, FOLIAGE, SKI, TRAILS, type MonthDay, type Range, type Ski, type Trails } from "./season-dates";
import type { Place } from "./places";
import type { Activity, Trip } from "./types";

/**
 * Season fit (D-026, domain-rules.md §7): how good each day of a usual year is for an activity at an airport, from
 * 0 to 1. Everything else follows from those 365 numbers: a window's score, the best months, the bars under the month
 * buttons and the sentence above them. The fare job (to choose which windows to price) and the app (to rank them)
 * both use this, so they agree.
 */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const round2 = (x: number) => Math.round(x * 100) / 100;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/* ---------- A usual year, as 365 days ---------- */

/** Any year without a 29 Feb: which one doesn't matter. */
const YEAR = "2027";
const DAYS: ISODate[] = eachDay(`${YEAR}-01-01`, `${YEAR}-12-31`);
const DAY_OF = new Map(DAYS.map((d, i) => [d.slice(5), i]));
const dayOfYear = (md: MonthDay) => DAY_OF.get(md) ?? DAY_OF.get("02-28")!;
/** Days forward from a to b, round the end of the year. */
const ahead = (a: number, b: number) => (b - a + 365) % 365;

/** Days from `day` to the nearest day of a range: 0 inside, negative before it, positive after. */
function daysFrom(day: number, [from, to]: Range): number {
  const a = dayOfYear(from), b = dayOfYear(to);
  if (ahead(a, day) <= ahead(a, b)) return 0;
  const before = ahead(day, a), after = ahead(b, day);
  return before <= after ? -before : after;
}

/* ---------- One day's score ---------- */

/** 0 up to 2 mm of rain a day, 1 from 9 mm: roughly a dry month and a monsoon one. */
const wetness = (c: ClimateDay) => clamp01((c.rain - 2) / 7);

const beachDay = (c: ClimateDay) => (1 - wetness(c)) * clamp01((c.high - 20) / 6);

/** Best with highs of 16–28°C. Rain takes off up to half: a wet day still has restaurants and museums. */
const cityDay = (c: ClimateDay) => clamp01(1 - tooCold(c) - tooHot(c)) * (1 - 0.5 * wetness(c));
const tooCold = (c: ClimateDay) => Math.max(0, 16 - c.high) / 14;
const tooHot = (c: ClimateDay) => Math.max(0, c.high - 28) / 8;

/** Full within a week of the peak, gone three weeks from it. */
const foliageDay = (peak: Range, day: number) => clamp01((21 - Math.abs(daysFrom(day, peak))) / 14);

function skiDay({ lifts, depth, full }: Ski, day: number): number {
  if (daysFrom(day, lifts) !== 0) return 0;
  if (depth) return onDay(DAYS[day], (m) => depth[m]) / Math.max(...depth);
  const off = full ? daysFrom(day, full) : 0;
  if (off === 0) return 1;
  const [opens, closes] = lifts.map(dayOfYear), [from, to] = full!.map(dayOfYear);
  return off < 0 ? ahead(opens, day) / ahead(opens, from) : ahead(day, closes) / ahead(to, closes);
}

/** Full while the trails are open, fading over two weeks either side. */
const trailDay = ({ open }: Trails, day: number) => Math.max(...open.map(({ range, score = 1 }) => score * clamp01(1 - Math.abs(daysFrom(day, range)) / 14)));

/** The year's scores for one airport; undefined without data. */
function yearAt(activity: Activity, airport: string): number[] | undefined {
  const peak = FOLIAGE[airport], ski = SKI[airport], trails = TRAILS[airport];
  if (activity === "foliage") return peak && DAYS.map((_, i) => foliageDay(peak, i));
  if (activity === "skiing") return ski && DAYS.map((_, i) => skiDay(ski, i));
  if (activity === "hiking" && trails) return DAYS.map((_, i) => trailDay(trails, i));
  if (!climateOn(airport, DAYS[0])) return undefined;
  const day = activity === "beach" ? beachDay : cityDay;
  return DAYS.map((d) => day(climateOn(airport, d)!));
}

/* ---------- A place's year ---------- */

interface Year {
  /** 365 scores. */
  days: number[];
  /** The best day's score. */
  best: number;
  /** The airports it's from, one per city. */
  airports: string[];
}

const years = new Map<string, Year | undefined>();

/** Several cities together: their average, each city once. Airports without data are left out. */
function yearOf(activity: Activity, airports: string[]): Year | undefined {
  const key = `${activity}:${airports.join()}`;
  if (!years.has(key)) {
    const found = searchPoints(airports).flatMap((p) => {
      const airport = p.airports.find((a) => yearAt(activity, a));
      return airport ? [{ airport, days: yearAt(activity, airport)! }] : [];
    });
    const days = found.length ? DAYS.map((_, i) => mean(found.map((f) => f.days[i]))) : [];
    years.set(key, found.length ? { days, best: Math.max(...days), airports: found.map((f) => f.airport) } : undefined);
  }
  return years.get(key);
}

/** Below this on its best day, a place has no season for an activity at all: a beach in Iceland. */
const NO_SEASON = 0.2;
const seasonOf = (activity: Activity, airports: string[]) => {
  const y = yearOf(activity, airports);
  return y && y.best >= NO_SEASON ? y : undefined;
};

/** One goal, or several with the main one first. */
type Goals = Activity | Activity[];
const listOf = (goals: Goals) => (Array.isArray(goals) ? goals : [goals]);

/** A place's year for a trip's goals: `parts` has each goal's own. */
interface TripYear {
  days: number[];
  best: number;
  parts: (Year & { activity: Activity })[];
}

/**
 * Several goals together: their average, so the best dates suit all of them (D-030). Goals with no season here are left
 * out. `landing` is the airport flown into when that's known; a goal with no season there keeps the trip's average.
 */
function seasonYear(goals: Goals, airports: string[], landing: string[] = []): TripYear | undefined {
  const parts = listOf(goals).flatMap((activity) => {
    const y = (landing.length && seasonOf(activity, landing)) || seasonOf(activity, airports);
    return y ? [{ ...y, activity }] : [];
  });
  if (parts.length < 2) return parts[0] && { days: parts[0].days, best: parts[0].best, parts };
  const days = DAYS.map((_, i) => mean(parts.map((p) => p.days[i])));
  return { days, best: Math.max(...days), parts };
}

/** The best two weeks of each month, averaged: 12 scores. What the bars under the month buttons show. */
export function monthScores(goals: Goals, airports: string[]): number[] | undefined {
  const y = seasonYear(goals, airports);
  return y && Array.from({ length: 12 }, (_, m) => {
    const days = daysOfMonth(y.days, m).sort((a, b) => b - a);
    return round2(mean(days.slice(0, 14)));
  });
}
const daysOfMonth = (days: number[], m: number) => days.filter((_, i) => Number(DAYS[i].slice(5, 7)) === m + 1);

/** Which months have a few days close to the year's best. */
const goodMonths = (y: Pick<Year, "days" | "best">) => Array.from({ length: 12 }, (_, m) => daysOfMonth(y.days, m).filter((s) => s >= 0.8 * y.best).length >= 3);

/** Months to search at most: each adds fare searches. */
const MONTHS_MAX = 4;

/**
 * The months to leave in, 1–12 in calendar order round the year ([12, 1, 2]): the run of months with a few days close
 * to the year's best, around the best month. Undefined when there's no season data.
 */
export function bestMonths(goals: Goals, airports: string[]): number[] | undefined {
  const y = seasonYear(goals, airports), scores = monthScores(goals, airports);
  if (!y || !scores) return undefined;
  const good = goodMonths(y);
  let first = scores.indexOf(Math.max(...scores)), length = 1;
  while (length < 12 && good[(first + 11) % 12]) { first = (first + 11) % 12; length++; }
  while (length < 12 && good[(first + length) % 12]) length++;
  // A longer run is cut to its best four months, or the middle ones when they're equal.
  const cut = Math.min(length, MONTHS_MAX);
  const options = Array.from({ length: length === 12 ? 12 : length - cut + 1 }, (_, i) => {
    const months = Array.from({ length: cut }, (_, k) => (first + i + k) % 12);
    return { months, sum: round2(months.reduce((s, m) => s + scores[m], 0)), off: Math.abs(i - (length - cut) / 2) };
  });
  return options.reduce((a, b) => (b.sum > a.sum || (b.sum === a.sum && b.off < a.off) ? b : a)).months.map((m) => m + 1);
}

/* ---------- One window ---------- */

export interface SeasonFit {
  /** S ∈ [0, 1]: the window's average day. */
  season: number;
  /** "In season", "Edge of season", … */
  seasonNote: string;
  /** Why: "1 week before peak colour". With several goals, the first two reasons. */
  seasonWhy?: string;
}

/**
 * How well a window's dates suit the trip. `landing` is the airport it flies into, when that's known: a trip to Tokyo
 * or Sapporo has two autumns. Without season data it's the share of days in the months the person picked.
 */
export function seasonFit(trip: Pick<Trip, "activity" | "alsoFor" | "airports" | "months">, depart: ISODate, ret: ISODate, landing: string[] = []): SeasonFit {
  const dates = eachDay(depart, ret);
  const y = seasonYear(goalsOf(trip), trip.airports, landing);
  if (!y) {
    if (!trip.months?.length) return { season: 0.5, seasonNote: "" };
    const season = round2(dates.filter((d) => trip.months!.includes(Number(d.slice(5, 7)))).length / dates.length);
    return { season, seasonNote: season >= 1 ? "In your months" : "Partly in your months" };
  }
  const days = dates.map((d) => dayOfYear(d.slice(5)));
  const season = mean(days.map((i) => y.days[i]));
  // The score compares places; the words are about this one: Bangkok's best weeks are in season, though never above 0.5.
  const why = y.parts.map((p) => whyOf(p.activity, p.airports, days, stateOf(mean(days.map((i) => p.days[i])), p.best)));
  return { season: round2(season), seasonNote: stateOf(season, y.best), seasonWhy: [...new Set(why)].slice(0, 2).join(" · ") };
}

const stateOf = (season: number, best: number) => (season >= 0.75 * best ? "In season" : season >= 0.25 * best ? "Edge of season" : "Out of season");

const weeks = (days: number) => {
  const n = Math.max(1, Math.round(Math.abs(days) / 7));
  return `${n} week${n === 1 ? "" : "s"}`;
};
/** Too far from a season to count the weeks. */
const FAR = 8 * 7 + 3;

/** Days from the ranges to the nearest day of a window, signed as daysFrom; to its middle day when it only clips one. */
function nearest(days: number[], ranges: Range[]): number {
  const from = (ds: number[]) => ranges.flatMap((r) => ds.map((d) => daysFrom(d, r))).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  return from(days) || from([days[Math.floor(days.length / 2)]]);
}

function whyOf(activity: Activity, airports: string[], days: number[], state: string): string {
  if (activity === "foliage") {
    const off = nearest(days, airports.map((a) => FOLIAGE[a]));
    if (state === "In season" || off === 0) return "Peak colour";
    return Math.abs(off) > FAR ? "No autumn colour" : `${weeks(off)} ${off < 0 ? "before" : "after"} peak colour`;
  }
  if (activity === "skiing") {
    const skis = airports.map((a) => SKI[a]);
    const snow = mean(days.map((d) => mean(skis.map((s) => skiDay(s, d)))));
    if (snow === 0) return "Lifts are shut";
    if (snow >= 0.8) return skis.every((s) => s.depth) ? "Deepest snow" : "Most runs open";
    return snow >= 0.5 ? "Good snow" : "Thin snow";
  }
  const trails = activity === "hiking" ? airports.map((a) => TRAILS[a]).find(Boolean) : undefined;
  if (trails) {
    const off = nearest(days, trails.open.map((o) => o.range));
    if (state === "In season" || off === 0) return trails.season;
    return Math.abs(off) > FAR ? `Outside ${trails.season}` : `${weeks(off)} ${off < 0 ? "before" : "after"} ${trails.season}`;
  }
  const climate = days.flatMap((d) => airports.flatMap((a) => climateOn(a, DAYS[d]) ?? []));
  const rain = mean(climate.map((c) => c.rain)), high = Math.round(mean(climate.map((c) => c.high)));
  return `${rain < 2.5 ? "Dry" : rain < 6 ? "Some rain" : "Wet"}, highs of ${high}°`;
}

/** "Golden Week" when the window touches a week the whole country travels. A note only: it doesn't change the score. */
export function crowdsIn(countryCode: string, depart: ISODate, ret: ISODate): string | undefined {
  const names = (CROWDS[countryCode] ?? []).filter(({ from, to }) => {
    if (from.length > 5) return from <= ret && to >= depart;
    return eachDay(depart, ret).some((d) => daysFrom(dayOfYear(d.slice(5)), [from, to]) === 0);
  }).map((w) => w.name);
  return names.join(" and ") || undefined;
}

/** The airport a journey out lands at, for `landing`; nothing when the flights aren't known. */
export const landingOf = (segments?: Segment[]): string[] => (segments?.length ? [segments[segments.length - 1].to] : []);

/** Everything about a window that doesn't depend on its fare: season fit, crowds, and what the weather is usually like. */
export function windowFacts(trip: Pick<Trip, "activity" | "alsoFor" | "countryCode" | "months" | "airports">, depart: ISODate, ret: ISODate, landing: string[] = []): SeasonFit & { crowds?: string; weather?: Weather } {
  return {
    ...seasonFit(trip, depart, ret, landing),
    crowds: crowdsIn(trip.countryCode, depart, ret),
    weather: weatherFor([...landing, ...trip.airports], depart, ret),
  };
}

/* ---------- In words, for the form ---------- */

const month = (m: number) => monthShort(m - 1);
/** "in Apr", "in Nov and Dec", "from Dec to Mar". */
export const monthsInWords = (ms: number[]) => (ms.length < 3 ? `in ${ms.map(month).join(" and ")}` : `from ${month(ms[0])} to ${month(ms[ms.length - 1])}`);

/**
 * The cities a sentence is about: the picked ones, or only those with data. One or two by name, more as `many`.
 * `place` has only the cities picked.
 */
const cityNames = (place: Place, many: string, withData?: string[]) => {
  const cities = place.cities.filter((c) => !withData || c.codes.some((code) => withData.includes(code)));
  const names = [...new Set(cities.map((c) => c.label.split(" · ")[0]))];
  return { text: names.length < 3 ? names.join(" and ") : many, plural: names.length === 2 };
};
const codesOf = (place: Place) => place.cities.flatMap((c) => c.codes);

const NOUN: Record<Activity, string> = { foliage: "foliage", skiing: "skiing", beach: "beaches", food: "food", city: "wandering", hiking: "hiking" };
const dayMonth = (md: MonthDay) => `${Number(md.slice(3))} ${month(Number(md.slice(0, 2)))}`;

const inList = (goals: Activity[], word: "and" | "or") => {
  const nouns = goals.map((g) => NOUN[g]);
  return nouns.length < 2 ? nouns.join("") : `${nouns.slice(0, -1).join(", ")} ${word} ${nouns[nouns.length - 1]}`;
};

/** Why the form can't suggest months. */
export function noSeason(goals: Goals, place: Place): string {
  const { text } = cityNames(place, ""), there = text ? `in ${text}` : "there";
  const [activity, ...more] = listOf(goals);
  if (more.length) return `There's no best season for ${inList([activity, ...more], "or")} ${there}. Pick your months.`;
  if (!yearOf(activity, codesOf(place))) return `No season data for ${NOUN[activity]} ${there} yet. Pick your months.`;
  return activity === "beach" ? `It's never really beach weather ${there}. Pick your months.` : `The weather ${there} is never great. Pick your months.`;
}

/** When a place is at its best, in a sentence or two. Undefined when there's no season data. */
export function seasonWords(goals: Goals, place: Place): string | undefined {
  const airports = codesOf(place), all = seasonYear(goals, airports), months = bestMonths(goals, airports);
  if (!all || !months) return undefined;
  if (listOf(goals).length > 1) return goalsWords(listOf(goals), all, place, months);
  const [y] = all.parts, { activity } = y;
  const { text, plural } = cityNames(place, place.name, y.airports), when = monthsInWords(months);
  if (activity === "foliage") {
    const peaks = y.airports.map((a) => FOLIAGE[a]);
    const first = peaks.map((r) => r[0]).sort()[0], last = peaks.map((r) => r[1]).sort().at(-1)!;
    return `Leaves in ${text} usually peak ${first === last ? `around ${dayMonth(first)}` : `between ${dayMonth(first)} and ${dayMonth(last)}`}.`;
  }
  if (activity === "skiing") return `Skiing ${text === place.name ? "in" : "near"} ${text} is best ${when}.`;
  const trails = activity === "hiking" ? y.airports.map((a) => TRAILS[a]).find(Boolean) : undefined;
  if (trails) return `Hiking ${trails.where} is best ${when}.`;
  const is = plural ? "are" : "is";
  if (goodMonths(y).every(Boolean)) return `${text} ${is} good all year, and best ${when}.`;
  const worst = worstTime(activity, y, months);
  return `${text} ${is} best ${when}.${worst ? ` ${worst}` : ""}`;
}

/** The same for several goals, saying which of them those months don't suit and which weren't counted. */
function goalsWords(goals: Activity[], { parts }: TripYear, place: Place, months: number[]): string {
  const { text, plural } = cityNames(place, place.name, parts.flatMap((p) => p.airports));
  const suits = (p: TripYear["parts"][number]) => {
    const scores = monthScores(p.activity, p.airports)!;
    return Math.max(...months.map((m) => scores[m - 1])) >= 0.25 * p.best;
  };
  const suited = parts.filter(suits).map((p) => p.activity), missed = parts.filter((p) => !suits(p)).map((p) => p.activity);
  const without = goals.filter((g) => !parts.some((p) => p.activity === g));
  return [
    `For ${inList(suited, "and")}, ${text} ${plural ? "are" : "is"} best ${monthsInWords(months)}.`,
    missed.length > 0 && `That's out of season for ${inList(missed, "and")}.`,
    without.length > 0 && `There's no season for ${inList(without, "or")} there.`,
  ].filter(Boolean).join(" ");
}

/** "Oct to Dec is the wettest time", when the worst of the year is much worse than the best. */
function worstTime(activity: Activity, y: Year, best: number[]): string | undefined {
  const scores = Array.from({ length: 12 }, (_, m) => mean(daysOfMonth(y.days, m)));
  const low = scores.indexOf(Math.min(...scores));
  if (scores[low] > 0.6 * y.best) return undefined;
  const at = (m: number, of: (c: ClimateDay) => number) => mean(y.airports.map((a) => of(climateOn(a, `${YEAR}-${String(m + 1).padStart(2, "0")}-15`)!)));
  // What takes the most off that month's score.
  const beach = activity === "beach";
  const causes = [
    { word: "wettest", cost: at(low, wetness) * (beach ? 1 : 0.5), of: (c: ClimateDay) => c.rain },
    { word: "coldest", cost: at(low, (c) => (beach ? 1 - clamp01((c.high - 20) / 6) : tooCold(c))), of: (c: ClimateDay) => -c.high },
    { word: "hottest", cost: at(low, (c) => (beach ? 0 : tooHot(c))), of: (c: ClimateDay) => c.high },
  ];
  const cause = causes.reduce((a, b) => (b.cost > a.cost ? b : a));
  const spells = Array.from({ length: 12 }, (_, m) => [m, (m + 1) % 12, (m + 2) % 12]).map((ms) => ({ ms, sum: ms.reduce((s, m) => s + at(m, cause.of), 0) }));
  const { ms } = spells.reduce((a, b) => (b.sum > a.sum ? b : a));
  if (ms.some((m) => best.includes(m + 1))) return undefined;
  return `${month(ms[0] + 1)} to ${month(ms[2] + 1)} is the ${cause.word} time.`;
}
