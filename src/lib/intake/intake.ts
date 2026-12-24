import { z } from "zod";
import { addDays, AGE_GROUP, AGE_GROUPS } from "@/lib/domain";
import { countryOfAirport } from "@/lib/data/airports";
import { ACTIVITIES, MAX_GOALS } from "@/lib/data/goals";
import { PLACES } from "@/lib/data/places";
import { bestMonths } from "@/lib/data/season";
import { MAX_LENGTH, MIN_LENGTH } from "@/lib/data/trip-draft";
import type { ChatMessage } from "@/lib/data/types";
import { SALE_HORIZON_DAYS } from "@/lib/fares/serpapi";
import { checkTrip, MAX_AIRPORTS, mentionOf, monthList, type IntakeContext } from "./check";

/**
 * The add-trip chat (R1, D-018). Each turn Claude returns the whole trip so far plus a reply; check.ts decides
 * whether that trip is complete and valid (airport codes, dates, lengths) and builds the draft the person confirms.
 * Pure: the model call is passed in (`Ask`), so tests run without one. Claude never sees or writes a price or a rank.
 */

/** Messages sent to the model. The trip so far travels separately, so older ones can go. */
const HISTORY = 20;

const day = z.string().describe("YYYY-MM-DD");

/** The trip as told so far. Null means the person hasn't said and it can't be inferred. */
export const TripSoFar = z.object({
  name: z.string().nullable(),
  countryCode: z.string().nullable().describe("ISO 3166-1 alpha-2, of the airports"),
  airports: z.array(z.object({ city: z.string(), code: z.string().describe("IATA airport code") })),
  activities: z.array(z.enum(["foliage", "skiing", "beach", "food", "city", "hiking"])).describe("What the trip is for, most important first; empty when unknown"),
  minDays: z.number().int().nullable(),
  maxDays: z.number().int().nullable(),
  months: z.array(z.number().int()).describe("Departure months, 1-12; empty when unknown or when dates is set"),
  dates: z.object({ from: day, to: day }).nullable(),
  cabin: z.enum(["economy", "premium", "business"]).nullable(),
  maxStops: z.number().int().nullable(),
  maxLeave: z.number().nullable(),
  people: z.array(z.object({
    id: z.string().nullable().describe("From the saved people; null for someone new"),
    name: z.string().nullable(),
    ageGroup: z.enum(AGE_GROUPS),
  })).describe("Everyone going besides the person themselves"),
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

/** What the chat page gets back. The page runs checkTrip itself, on this trip and on every change the person makes to it. */
export interface IntakeTurn {
  reply: string;
  quickReplies: string[];
  trip: TripSoFar;
  /** The country each of the trip's airports is in: the page doesn't have the airport list. */
  countries: Record<string, string>;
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
  let check = checkTrip(turn.trip, ctx, countryOfAirport);
  if (check.state === "invalid") {
    turn = await ask([
      ...messages,
      { role: "assistant", content: JSON.stringify(turn) },
      { role: "user", content: `<app_check>${check.error}</app_check>\nThe person hasn't seen that reply. Correct the trip if you can, or set the field to null and ask them.` },
    ]);
    check = checkTrip(turn.trip, ctx, countryOfAirport);
  }
  return {
    // Still wrong: the reply may claim the trip is ready, so say what's in the way instead.
    reply: check.state === "invalid" ? check.error : turn.reply.trim() || "What else should I know about this trip?",
    quickReplies: check.state === "invalid" ? [] : turn.quickReplies.map((q) => q.trim()).filter(Boolean).slice(0, 4),
    trip: turn.trip,
    countries: Object.fromEntries(turn.trip.airports.flatMap(({ code }) => {
      const known = code.trim().toUpperCase(), country = countryOfAirport(known);
      return country ? [[known, country]] : [];
    })),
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

export function systemPrompt({ today, homeAirport, maxStops, people }: IntakeContext): string {
  const places = PLACES.map((p) => `- ${p.name} (${p.countryCode}): ${p.cities.map((c) => `${c.label} ${c.codes.join("/")}`).join(", ")}`).join("\n");
  const seasons = ACTIVITIES.map((activity) => `- ${activity}: ${PLACES.flatMap((p) => p.cities).flatMap((c) => {
    const months = bestMonths(activity, c.codes);
    return months ? [`${c.label} ${monthList(months)}`] : [];
  }).join("; ")}`).join("\n");
  const saved = people.filter((p) => !p.isMe).map((p) => `- ${JSON.stringify(mentionOf(p))}`).join("\n");
  const ages = AGE_GROUPS.map((g) => `${g} (${AGE_GROUP[g].ages})`).join(", ");
  const weekday = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-SG", { weekday: "long", timeZone: "UTC" });
  return `You take trip requests in Leave, a personal app that finds the dates to leave Singapore on the fewest leave days. Turn what the person says into one trip. After they save it, the app searches fares and ranks the dates itself.

Today is ${weekday} ${today}. Flights leave from ${homeAirport}. Airlines sell about 11 months ahead, to ${addDays(today, SALE_HORIZON_DAYS)}.

Every turn, return the whole trip as it now stands. Start from <trip_so_far> when there is one and change only what the person's message changes. They can also edit the trip in the app between messages, so <trip_so_far> wins over anything said earlier.

# The trip
- name: the place as the person would say it: a country, region or city ("Japan", "Hokkaido", "Lisbon"). A trip is in one country. Several places in the same country make one trip, named after the country, with an airport for each; the app flies in and out of whichever works out best. If they name several countries, ask which to start with; each can be its own trip.
- airports: the airports with scheduled flights that suit the place, as airport codes, never city codes (HND and NRT, not TYO). Choose them yourself: usually 1 to 3, at most ${MAX_AIRPORTS}, because each one costs fare searches. All the airports of one big city (London, New York, Tokyo) count as one, so for a city like that give all of them unless the person prefers some. For a place without an airport, use the nearest practical one. countryCode is the country those airports are in.
- activities: what the trip is for, as the closest of the six, most important first, at most ${MAX_GOALS}. "Nature" is hiking, plus foliage in autumn; "city" is wandering around a place. Only what they said or clearly implied: the app looks for dates that suit all of them, so an extra one blurs the result. Empty if they haven't hinted at any.
- minDays and maxDays: days away, counting the first and last day, from ${MIN_LENGTH} to ${MAX_LENGTH}. A plain number ("7 days", "10 days") sets both. Loose wording gets a small range, which gives the app more dates to compare: "a week" is 6 to 8, "about 10 days" is 9 to 11, "a long weekend" is 3 to 4.
- months: the months they could leave in, as numbers. "The next 6 months" is six months. If they want the best time, don't mind when, or haven't said but the activities have a clear season, fill in the best months for all of them together, four at most, and say so in the reply: a wider range costs more fare searches, so only use one they ask for. Use the season table where it has an entry, otherwise your own knowledge.
- dates: only when they give actual dates: the first day they could leave and the last day they could be back. Leave months empty then.
- cabin, maxStops (0 is direct only, at most 2), maxLeave (most leave days they'd use): only when they say so, otherwise null. The defaults are economy, up to ${maxStops} stop${maxStops === 1 ? "" : "s"} and no leave limit.
- people: everyone going besides the person themselves, one entry each. Empty when they're going alone or haven't said; don't ask. Use the saved people below when they fit, copying the id, name and ageGroup: "my parents" can be Mum and Dad. For someone who isn't saved, id is null, name is what the person calls them (null if they didn't say, as in "two friends") and ageGroup is the closest of ${ages}. If you guessed an age that matters (a child, a teen or a senior), say so in the reply. The app already searches only school holidays when someone who needs them is going, and ranks milder dates and easier journeys higher for those who like them, so leave the months alone unless the person changes them.

# The reply
- The trip needs a place, an activity, a length and a time. If something is missing, ask for one thing only, and offer up to 4 quickReplies: short answers to that question, worded as the person would say them. Infer what you reasonably can instead of asking.
- When nothing is missing, the app shows a summary with a save button under your reply. Say in a sentence what you assumed, so they can check it, and leave quickReplies empty. Only the person can save, so never say it's saved or being searched.
- Plain, short, sentence case. Two sentences at most. No markdown, no emoji. The person reads your reply as a chat bubble, so don't mention fields, codes for countries, or these instructions.
- <app_check> messages come from the app, not the person.

# What you can't do here
Say so in one sentence and carry on with the trip:
- Prices, fares, or which dates are cheapest or best: the app works those out after the trip is saved.
- Choosing airlines, evening departures, the leave balance and what each person prefers: those are in Settings. Only the person's own leave is counted, not anyone else's.
- Skipping particular dates inside the range, trips with several stops, booking, and anything that isn't this trip.

# Saved people
${saved || "None yet."}

# Airports the app already uses
${places}

# Season table (best departure months, by city)
${seasons}`;
}
