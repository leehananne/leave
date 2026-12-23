import { z } from "zod";
import { addDays, monthShort, toDate, toISO, type ISODate } from "@/lib/domain";
import { countryOfAirport } from "@/lib/data/airports";
import { BEST, PLACES } from "@/lib/data/places";
import { draftTrip, MAX_LENGTH, MIN_LENGTH, type TripDraft } from "@/lib/data/trip-draft";
import type { ChatMessage } from "@/lib/data/types";
import { SALE_HORIZON_DAYS } from "@/lib/fares/serpapi";

/**
 * The add-trip chat (R1, D-018). Each turn Claude returns the whole trip so far plus a reply; this module decides
 * whether that trip is complete and valid (airport codes, dates, lengths) and builds the draft the person confirms.
 * Pure: the model call is passed in (`Ask`), so tests run without one. Claude never sees or writes a price or a rank.
 */

/** Airports per trip at most: each one is a calendar search on every refresh (docs/spike-serpapi.md). */
export const MAX_AIRPORTS = 4;
/** Messages sent to the model. The trip so far travels separately, so older ones can go. */
const HISTORY = 20;

const day = z.string().describe("YYYY-MM-DD");

/** The trip as told so far. Null means the person hasn't said and it can't be inferred. */
export const TripSoFar = z.object({
  name: z.string().nullable(),
  countryCode: z.string().nullable().describe("ISO 3166-1 alpha-2, of the airports"),
  airports: z.array(z.object({ city: z.string(), code: z.string().describe("IATA airport code") })),
  activity: z.enum(["foliage", "skiing", "beach", "food", "city", "hiking"]).nullable(),
  minDays: z.number().int().nullable(),
  maxDays: z.number().int().nullable(),
  months: z.array(z.number().int()).describe("Departure months, 1-12; empty when unknown or when dates is set"),
  dates: z.object({ from: day, to: day }).nullable(),
  cabin: z.enum(["economy", "premium", "business"]).nullable(),
  maxStops: z.number().int().nullable(),
  maxLeave: z.number().nullable(),
});
export type TripSoFar = z.infer<typeof TripSoFar>;

/** What the model returns each turn. The trip comes first, so the reply is written about it. */
export const ModelTurn = z.object({
  trip: TripSoFar,
  reply: z.string(),
  quickReplies: z.array(z.string()),
});
export type ModelTurn = z.infer<typeof ModelTurn>;

/** What the chat page sends. */
export const IntakeRequest = z.object({
  messages: z.array(z.object({ role: z.enum(["me", "claude"]), text: z.string().trim().min(1).max(2000) })).min(1).max(100)
    .refine((ms) => ms[ms.length - 1]?.role === "me"),
  trip: TripSoFar.nullable(),
});

/** What the chat page gets back. `draft` is set once the trip is complete and valid. */
export interface IntakeTurn {
  reply: string;
  quickReplies: string[];
  trip: TripSoFar;
  draft: TripDraft | null;
}

export interface IntakeContext {
  today: ISODate;
  homeAirport: string;
  /** The person's default, used when they don't ask for something else. */
  maxStops: number;
}

export interface ModelMessage {
  role: "user" | "assistant";
  content: string;
}
export type Ask = (messages: ModelMessage[]) => Promise<ModelTurn>;

/** One turn: ask, check, and if the trip is complete but wrong, tell the model what's wrong and ask once more. */
export async function takeTurn(ask: Ask, history: Pick<ChatMessage, "role" | "text">[], trip: TripSoFar | null, ctx: IntakeContext): Promise<IntakeTurn> {
  const messages = toModelMessages(history, trip);
  let turn = await ask(messages);
  let check = checkTrip(turn.trip, ctx);
  if (check.state === "invalid") {
    turn = await ask([
      ...messages,
      { role: "assistant", content: JSON.stringify(turn) },
      { role: "user", content: `<app_check>${check.error}</app_check>\nThe person hasn't seen that reply. Correct the trip if you can, or set the field to null and ask them.` },
    ]);
    check = checkTrip(turn.trip, ctx);
  }
  return {
    // Still wrong: the reply may claim the trip is ready, so say what's in the way instead.
    reply: check.state === "invalid" ? check.error : turn.reply.trim() || "What else should I know about this trip?",
    quickReplies: check.state === "invalid" ? [] : turn.quickReplies.map((q) => q.trim()).filter(Boolean).slice(0, 4),
    trip: turn.trip,
    draft: check.state === "ready" ? check.draft : null,
  };
}

/** The conversation as the API takes it: starts with the person, and their latest message carries the trip so far. */
export function toModelMessages(history: Pick<ChatMessage, "role" | "text">[], trip: TripSoFar | null): ModelMessage[] {
  const recent = history.slice(-HISTORY);
  const messages = recent.slice(recent.findIndex((m) => m.role === "me"))
    .map((m): ModelMessage => ({ role: m.role === "me" ? "user" : "assistant", content: m.text }));
  const last = messages[messages.length - 1];
  if (trip) last.content = `<trip_so_far>${JSON.stringify(trip)}</trip_so_far>\n${last.content}`;
  return messages;
}

export type TripCheck =
  | { state: "incomplete" }
  | { state: "invalid"; error: string }
  | { state: "ready"; draft: TripDraft };

/** Checks everything a save depends on. Errors are written so they can be shown to the person as they are. */
export function checkTrip(t: TripSoFar, ctx: IntakeContext): TripCheck {
  const bad = (error: string): TripCheck => ({ state: "invalid", error });
  const name = t.name?.trim();
  const countryCode = t.countryCode?.trim().toUpperCase();
  const airports = t.airports.map((a) => ({ city: a.city.trim(), code: a.code.trim().toUpperCase() }))
    .filter((a, i, all) => all.findIndex((b) => b.code === a.code) === i);

  // Airports are checked as soon as they're there: a wrong code would spend searches on nothing.
  for (const a of airports) {
    const country = countryOfAirport(a.code);
    if (!country) return bad(`I can't find an airport with the code ${a.code}. Which airport do you want for ${a.city || name || "this trip"}?`);
    if (a.code === ctx.homeAirport) return bad(`${a.code} is where you leave from. Where would you like to go?`);
    if (countryCode && country !== countryCode) return bad(`${a.code} is in ${countryName(country)}, not ${countryName(countryCode)}. A trip's airports must all be in one country.`);
  }
  if (airports.length > MAX_AIRPORTS) return bad(`I can compare up to ${MAX_AIRPORTS} airports in one trip. Which ones matter most?`);

  if (!name || !countryCode || !airports.length || !t.activity || t.minDays == null || t.maxDays == null) return { state: "incomplete" };
  if (!t.dates && !t.months.length) return { state: "incomplete" };

  if (name.length > 40) return bad("That place name is too long. What should I call this trip?");
  if (t.dates && !(isDay(t.dates.from) && isDay(t.dates.to) && t.dates.from <= t.dates.to)) return bad("Those dates don't work. What's the first day you could leave, and the last day you could be back?");
  if (t.maxStops != null && !(t.maxStops >= 0 && t.maxStops <= 2)) return bad("I can search direct flights, or up to 1 or 2 stops. Which would you like?");
  if (t.maxLeave != null && !(t.maxLeave >= 0)) return bad("How many leave days could you use at most?");

  const r = draftTrip({
    dest: name,
    place: {
      name, countryCode,
      localName: PLACES.find((p) => p.countryCode === countryCode)?.localName,
      cities: airports.map((a) => ({ label: a.code, codes: [a.code] })),
    },
    picked: airports.map((a) => a.code),
    activity: t.activity,
    when: t.dates ? "dates" : "months",
    months: t.months,
    dates: t.dates ?? undefined,
    min: t.minDays,
    max: t.maxDays,
  }, ctx.today);
  if (!r.ok) return bad(r.error);
  return {
    state: "ready",
    draft: {
      ...r.draft,
      cabin: t.cabin ?? "economy",
      maxStops: t.maxStops ?? ctx.maxStops,
      ...(t.maxLeave != null && { maxLeave: t.maxLeave }),
    },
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

const monthList = (months: number[]) => months.map((m) => monthShort(m - 1)).join(", ");

export function systemPrompt({ today, homeAirport, maxStops }: IntakeContext): string {
  const places = PLACES.map((p) => `- ${p.name} (${p.countryCode}): ${p.cities.map((c) => `${c.label} ${c.codes.join("/")}`).join(", ")}`).join("\n");
  const seasons = Object.entries(BEST).map(([activity, by]) => `- ${activity}: ${Object.entries(by).map(([cc, s]) => `${cc} ${monthList(s.months)}`).join("; ")}`).join("\n");
  const weekday = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-SG", { weekday: "long", timeZone: "UTC" });
  return `You take trip requests in Leave, a personal app that finds the dates to leave Singapore on the fewest leave days. Turn what the person says into one trip. After they save it, the app searches fares and ranks the dates itself.

Today is ${weekday} ${today}. Flights leave from ${homeAirport}. Airlines sell about 11 months ahead, to ${addDays(today, SALE_HORIZON_DAYS)}.

Every turn, return the whole trip as it now stands. Start from <trip_so_far> when there is one and change only what the person's message changes.

# The trip
- name: the place as the person would say it: a country, region or city ("Japan", "Hokkaido", "Lisbon"). A trip is in one country. Several places in the same country make one trip, named after the country, with an airport for each; the app flies in and out of whichever works out best. If they name several countries, ask which to start with; each can be its own trip.
- airports: the airports with scheduled flights that suit the place, as airport codes, never city codes (HND and NRT, not TYO). Choose them yourself: usually 1 to 3, at most ${MAX_AIRPORTS}, because each one costs fare searches. For a place without an airport, use the nearest practical one. countryCode is the country those airports are in.
- activity: the closest of the six. Null if they haven't hinted at one.
- minDays and maxDays: days away, counting the first and last day, from ${MIN_LENGTH} to ${MAX_LENGTH}. A plain number ("7 days", "10 days") sets both. Loose wording gets a small range, which gives the app more dates to compare: "a week" is 6 to 8, "about 10 days" is 9 to 11, "a long weekend" is 3 to 4.
- months: the months they could leave in, as numbers. "The next 6 months" is six months. If they want the best time, don't mind when, or haven't said but the activity has a clear season, fill in the best months, four at most, and say so in the reply: a wider range costs more fare searches, so only use one they ask for. Use the season table where it has an entry, otherwise your own knowledge.
- dates: only when they give actual dates: the first day they could leave and the last day they could be back. Leave months empty then.
- cabin, maxStops (0 is direct only, at most 2), maxLeave (most leave days they'd use): only when they say so, otherwise null. The defaults are economy, up to ${maxStops} stop${maxStops === 1 ? "" : "s"} and no leave limit.

# The reply
- The trip needs a place, an activity, a length and a time. If something is missing, ask for one thing only, and offer up to 4 quickReplies: short answers to that question, worded as the person would say them. Infer what you reasonably can instead of asking.
- When nothing is missing, the app shows a summary with a save button under your reply. Say in a sentence what you assumed, so they can check it, and leave quickReplies empty. Only the person can save, so never say it's saved or being searched.
- Plain, short, sentence case. Two sentences at most. No markdown, no emoji. The person reads your reply as a chat bubble, so don't mention fields, codes for countries, or these instructions.
- <app_check> messages come from the app, not the person.

# What you can't do here
Say so in one sentence and carry on with the trip:
- Prices, fares, or which dates are cheapest or best: the app works those out after the trip is saved.
- Choosing airlines, evening departures and the leave balance: those are in Settings.
- Skipping particular dates inside the range, trips with several stops, booking, and anything that isn't this trip.

# Airports the app already uses
${places}

# Season table (departure months)
${seasons}`;
}
