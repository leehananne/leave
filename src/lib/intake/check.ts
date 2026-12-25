import {
  AGE_GROUP, defaultPreferences, letterPicture, monthShort, nextHue, toDate, toISO, type ISODate, type Person,
} from "@/lib/domain";
import { searchPoints } from "@/lib/data/metros";
import { MAX_GOALS } from "@/lib/data/goals";
import { PLACES } from "@/lib/data/places";
import { draftTrip, type TripDraft } from "@/lib/data/trip-draft";
import type { PersonInput } from "@/lib/supabase/people-db";
import type { TripSoFar } from "./intake";

/**
 * Checks the trip a chat has worked out so far (R1, D-018). It runs on the server after each of Claude's turns, and in
 * the browser when the person changes a line of the summary, so it takes the airport lookup rather than importing
 * the 4,000-code list.
 */

/**
 * Airports per trip at most: each one is a calendar search on every refresh (docs/spike-serpapi.md). All the airports
 * of one big city count as one (metros.ts).
 */
export const MAX_AIRPORTS = 4;

export interface IntakeContext {
  today: ISODate;
  homeAirport: string;
  /** The person's default, used when they don't ask for something else. */
  maxStops: number;
  /** The people they travel with, as saved (D-020). */
  people: Person[];
}

/** The country an airport is in, or undefined when it isn't known. */
export type CountryOf = (code: string) => string | undefined;

export type Mentioned = TripSoFar["people"][number];

export type TripCheck =
  | { state: "incomplete"; missing: Missing }
  | { state: "invalid"; error: string }
  /** `newcomers` aren't saved yet; the draft's `people` has only the ones that are. */
  | { state: "ready"; draft: TripDraft; newcomers: Mentioned[] };

/** The first thing still needed, in the order the summary lists them. */
export type Missing = "place" | "activity" | "airports" | "when" | "length";

const same = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Pairs each person mentioned with a saved one, by id or else by name. Nobody saved is used twice. */
export function matchPeople(mentioned: Mentioned[], saved: Person[]): { mention: Mentioned; person?: Person }[] {
  const others = saved.filter((p) => !p.isMe);
  const once = mentioned.filter((m, i) => m.id == null || mentioned.findIndex((x) => x.id === m.id) === i);
  // Ids first, so a name can't take someone who's also mentioned by id.
  const byId = once.map((m) => others.find((p) => p.id === m.id));
  const used = new Set(byId.map((p) => p?.id));
  return once.map((mention, i) => {
    const person = byId[i] ?? others.find((p) => !used.has(p.id) && same(p.name, mention.name));
    if (person) used.add(person.id);
    return { mention, person };
  });
}

/** A saved person as the trip mentions them. */
export const mentionOf = (p: Person): Mentioned => ({ id: p.id, name: p.name ?? null, ageGroup: p.ageGroup });

/** Someone new, with what their age group usually wants. */
export const newPerson = (m: Mentioned, taken: Person[]): PersonInput => ({
  name: m.name?.trim().slice(0, 40) || undefined,
  ageGroup: m.ageGroup,
  ...defaultPreferences(m.ageGroup),
  picture: letterPicture(nextHue(taken.map((p) => p.picture.hue))),
});

/** What to call someone who isn't saved yet. */
export const mentionName = (m: Mentioned) => m.name?.trim() || AGE_GROUP[m.ageGroup].label;

/** Checks everything a save depends on. Errors are written so they can be shown to the person as they are. */
export function checkTrip(t: TripSoFar, ctx: IntakeContext, countryOf: CountryOf): TripCheck {
  const bad = (error: string): TripCheck => ({ state: "invalid", error });
  const missing = (m: Missing): TripCheck => ({ state: "incomplete", missing: m });
  const name = t.name?.trim();
  const countryCode = t.countryCode?.trim().toUpperCase();
  const airports = t.airports.map((a) => ({ city: a.city.trim(), code: a.code.trim().toUpperCase() }))
    .filter((a, i, all) => all.findIndex((b) => b.code === a.code) === i);

  // Airports are checked as soon as they're there: a wrong code would spend searches on nothing.
  for (const a of airports) {
    const country = countryOf(a.code);
    if (!country) return bad(`I can't find an airport with the code ${a.code}. Which airport do you want for ${a.city || name || "this trip"}?`);
    if (a.code === ctx.homeAirport) return bad(`${a.code} is where you leave from. Where would you like to go?`);
    if (countryCode && country !== countryCode) return bad(`${a.code} is in ${countryName(country)}, not ${countryName(countryCode)}. A trip's airports must all be in one country.`);
  }
  if (searchPoints(airports.map((a) => a.code)).length > MAX_AIRPORTS) return bad(`I can compare up to ${MAX_AIRPORTS} airports in one trip. Which ones matter most?`);

  if (!name || !countryCode) return missing("place");
  const [activity, ...alsoFor] = [...new Set(t.activities)].slice(0, MAX_GOALS);
  if (!activity) return missing("activity");
  if (!airports.length) return missing("airports");
  if (!t.dates && !t.months.length) return missing("when");
  if (t.minDays == null || t.maxDays == null) return missing("length");

  if (name.length > 40) return bad("That place name is too long. What should I call this trip?");
  if (t.dates && !(isDay(t.dates.from) && isDay(t.dates.to) && t.dates.from <= t.dates.to)) return bad("Those dates don't work. What's the first day you could leave, and the last day you could be back?");
  if (t.maxStops != null && !(t.maxStops >= 0 && t.maxStops <= 2)) return bad("I can search direct flights, or up to 1 or 2 stops. Which would you like?");
  if (t.maxLeave != null && !(t.maxLeave >= 0)) return bad("How many leave days could you use at most?");

  const matched = matchPeople(t.people, ctx.people);
  const r = draftTrip({
    dest: name,
    place: {
      name, countryCode,
      localName: PLACES.find((p) => p.countryCode === countryCode)?.localName,
      cities: airports.map((a) => ({ label: a.code, codes: [a.code] })),
    },
    picked: airports.map((a) => a.code),
    activity,
    alsoFor,
    when: t.dates ? "dates" : "months",
    months: t.months,
    dates: t.dates ?? undefined,
    min: t.minDays,
    max: t.maxDays,
    // Newcomers count too: they take a seat, and may be at school.
    people: matched.map(({ mention, person }, i) => person ?? { ...newPerson(mention, []), id: `new-${i}`, isMe: false }),
  }, ctx.today);
  if (!r.ok) return bad(r.error);
  return {
    state: "ready",
    draft: {
      ...r.draft,
      cabin: t.cabin ?? "economy",
      maxStops: t.maxStops ?? ctx.maxStops,
      ...(t.maxLeave != null && { maxLeave: t.maxLeave }),
      people: matched.flatMap(({ person }) => person?.id ?? []),
    },
    newcomers: matched.filter(({ person }) => !person).map(({ mention }) => mention),
  };
}

/** A real calendar date: 2027-02-30 would roll over to March. */
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toDate(s).getTime()) && toISO(toDate(s)) === s;

const countryName = (code: string) => {
  try {
    return new Intl.DisplayNames("en", { type: "region" }).of(code) ?? code;
  } catch {
    return code; // Not a well-formed country code.
  }
};

export const monthList = (months: number[]) => months.map((m) => monthShort(m - 1)).join(", ");
