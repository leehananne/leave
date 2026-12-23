import { addDays, defaultPreferences, eachDay, letterPicture, seatsFor, type ISODate, type Person, type PricedWindow, type PricePoint } from "@/lib/domain";
import { mentionOf } from "@/lib/intake/check";
import type { TripSoFar } from "@/lib/intake/intake";
import { weatherFor } from "./climate";
import type { ChatMessage, PastTrip, Trip, Update } from "./types";

/**
 * Seed data standing in for Supabase until the fare pipeline exists (decisions.md "Next steps").
 * Shapes follow architecture.md §4. Timestamps are relative to `now` so freshness labels stay meaningful.
 */

/** The airlines sample mode has on, and a typical set for tests. Someone new has none until they pick. */
export const SAMPLE_AIRLINES = ["SQ", "TR", "CX", "BR", "CI", "KE", "NH", "JL", "QR", "EK", "EY", "TK", "KL", "AF", "LH", "LX", "OS", "AY"];

const hoursAgo = (now: Date, h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

/** 30 daily snapshots ending today, drifting linearly from `from` to `to` with a small deterministic wobble. */
function history(now: Date, from: number, to: number): PricePoint[] {
  const today = now.toISOString().slice(0, 10);
  return Array.from({ length: 30 }, (_, i) => {
    const t = i / 29;
    const wobble = Math.round(Math.sin(i * 0.55) * 14 + Math.sin(i * 1.9) * 4);
    return { date: addDays(today, i - 29), price: Math.round(from + (to - from) * t + (i === 29 ? 0 : wobble)) };
  });
}

/** Screened calendar prices per departure day, from a cost-level pattern (1 = cheapest fifth … 5). */
function screenFrom(start: ISODate, levels: number[], base: number, step: number): Record<ISODate, number> {
  const out: Record<ISODate, number> = {};
  levels.forEach((lv, i) => (out[addDays(start, i)] = base + lv * step));
  return out;
}

/** Deterministic pseudo-levels for months without a hand-drawn pattern. */
function levelsFor(start: ISODate, end: ISODate, seed: number): number[] {
  return eachDay(start, end).map((_, i) => 1 + (Math.abs(Math.round(Math.sin(i * 0.9 + seed) * 2 + Math.cos(i * 0.31) * 2)) % 5));
}

const NOV_LEVELS = [3, 3, 2, 2, 2, 3, 4, 3, 2, 2, 1, 1, 2, 3, 3, 2, 2, 1, 1, 1, 2, 3, 3, 2, 2, 2, 3, 4, 4, 3];

/** The people in sample-data mode. Mum and Dad are on the Taiwan trip. */
export const SAMPLE_PEOPLE: Person[] = [
  { id: "mum", isMe: false, name: "Mum", ageGroup: "senior", ...defaultPreferences("senior"), picture: { style: "doodle", hue: "tomato", hair: "bob", extras: [] } },
  { id: "dad", isMe: false, name: "Dad", ageGroup: "senior", ...defaultPreferences("senior"), picture: { style: "doodle", hue: "sky", hair: "short", extras: ["glasses"] } },
  { id: "kai", isMe: false, name: "Kai", ageGroup: "child", ...defaultPreferences("child"), picture: letterPicture("olive") },
];

export function buildTrips(now: Date): Trip[] {
  const w = (p: Omit<PricedWindow, "fetchedAt"> & { fetchedAt?: string }, fetchedAt: string): PricedWindow => ({ ...p, fetchedAt: p.fetchedAt ?? fetchedAt });

  const japanAt = hoursAgo(now, 2);
  const japan: Trip = {
    id: "japan",
    name: "Japan",
    countryCode: "JP",
    localName: "日本",
    airports: ["HND", "NRT", "KIX"],
    activity: "foliage",
    hue: "red",
    lengths: [5, 6, 7, 8],
    earliest: "2027-10-01",
    latest: "2027-12-31",
    cabin: "economy",
    maxStops: 1,
    status: "watching",
    fetchedAt: japanAt,
    screen: {
      ...screenFrom("2027-10-01", levelsFor("2027-10-01", "2027-10-31", 1), 820, 130),
      ...screenFrom("2027-11-01", NOV_LEVELS, 820, 130),
      ...screenFrom("2027-12-01", levelsFor("2027-12-01", "2027-12-31", 4), 820, 130),
    },
    priced: [
      w({ depart: "2027-11-19", ret: "2027-11-25", price: 1180, confidence: "detailed", departTime: "19:40", returnTime: "18:10",
        carrier: "CX", stops: 1, via: "HKG", flightMinutes: 580, season: 0.98, seasonNote: "Peak foliage", priceLevel: "low",
        history: history(now, 1270, 1180) }, japanAt),
      w({ depart: "2027-11-12", ret: "2027-11-16", price: 1520, confidence: "detailed", departTime: "20:15", returnTime: "21:30",
        carrier: "KE", stops: 1, via: "ICN", flightMinutes: 545, season: 0.8, seasonNote: "Colour turning", priceLevel: "high",
        history: history(now, 1410, 1520) }, japanAt),
      w({ depart: "2027-11-26", ret: "2027-12-02", price: 1060, bagFee: 60, bagsExtra: true, confidence: "indicative", departTime: "23:55",
        returnTime: "07:20", carrier: "TR", stops: 0, flightMinutes: 410, season: 0.55, seasonNote: "Late colour", priceLevel: "typical",
        history: history(now, 1080, 1060) }, japanAt),
      w({ depart: "2027-11-20", ret: "2027-11-24", price: 1560, confidence: "detailed", departTime: "08:40", returnTime: "16:05",
        carrier: "SQ", stops: 0, flightMinutes: 420, season: 0.97, seasonNote: "Peak foliage", priceLevel: "typical",
        history: history(now, 1530, 1560) }, japanAt),
      w({ depart: "2027-11-05", ret: "2027-11-11", price: 1350, confidence: "detailed", departTime: "10:05", returnTime: "17:30",
        carrier: "NH", stops: 0, flightMinutes: 425, season: 0.62, seasonNote: "Early colour", priceLevel: "typical" }, japanAt),
      w({ depart: "2027-12-03", ret: "2027-12-09", price: 1290, confidence: "detailed", departTime: "21:30", returnTime: "15:20",
        carrier: "JL", stops: 0, flightMinutes: 430, season: 0.4, seasonNote: "Mostly bare", priceLevel: "typical" }, japanAt),
      w({ depart: "2027-10-29", ret: "2027-11-04", price: 1240, confidence: "detailed", departTime: "07:55", returnTime: "18:40",
        carrier: "BR", stops: 1, via: "TPE", flightMinutes: 610, season: 0.35, seasonNote: "Too early", priceLevel: "typical" }, japanAt),
    ],
  };

  const koreaAt = hoursAgo(now, 5);
  const korea: Trip = {
    id: "korea",
    name: "Korea",
    countryCode: "KR",
    localName: "한국",
    airports: ["ICN"],
    activity: "skiing",
    hue: "sky",
    lengths: [7],
    earliest: "2027-01-02",
    latest: "2027-02-28",
    cabin: "economy",
    maxStops: 1,
    status: "watching",
    fetchedAt: koreaAt,
    priced: [
      w({ depart: "2027-01-16", ret: "2027-01-22", price: 890, confidence: "detailed", departTime: "23:10", returnTime: "16:45",
        carrier: "KE", stops: 0, flightMinutes: 390, season: 0.95, seasonNote: "Deep snow", priceLevel: "typical",
        history: history(now, 920, 890) }, koreaAt),
      w({ depart: "2027-01-23", ret: "2027-01-29", price: 1030, confidence: "detailed", departTime: "23:10", returnTime: "16:45",
        carrier: "KE", stops: 0, flightMinutes: 390, season: 0.9, seasonNote: "Deep snow", priceLevel: "typical" }, koreaAt),
      w({ depart: "2027-02-06", ret: "2027-02-12", price: 1210, confidence: "detailed", departTime: "09:20", returnTime: "16:45",
        carrier: "OZ", stops: 0, flightMinutes: 400, season: 0.7, seasonNote: "Lunar New Year crowds", priceLevel: "high" }, koreaAt),
      w({ depart: "2027-01-09", ret: "2027-01-15", price: 980, confidence: "indicative", departTime: "22:00", returnTime: "07:10",
        carrier: "TR", stops: 0, flightMinutes: 395, bagsExtra: true, bagFee: 60, season: 0.85, seasonNote: "Good base", priceLevel: "typical" }, koreaAt),
    ],
  };

  // A trip for three: prices are for the group, and the cheapest dates are hot ones that Mum and Dad would rather avoid.
  const taiwanAt = hoursAgo(now, 74);
  const inTaipei = (p: Parameters<typeof w>[0]) => w({ ...p, weather: weatherFor(["TPE"], p.depart, p.ret) }, taiwanAt);
  const taiwan: Trip = {
    id: "taiwan",
    name: "Taiwan",
    countryCode: "TW",
    localName: "臺灣",
    airports: ["TPE"],
    activity: "food",
    hue: "mustard",
    lengths: [4],
    earliest: "2027-03-01",
    latest: "2027-05-31",
    people: ["mum", "dad"],
    seats: seatsFor(SAMPLE_PEOPLE.filter((p) => p.ageGroup === "senior")),
    cabin: "economy",
    maxStops: 1,
    status: "watching",
    fetchedAt: taiwanAt,
    refreshError: "The last 3 refreshes failed.",
    priced: [
      inTaipei({ depart: "2027-03-05", ret: "2027-03-08", price: 1230, confidence: "detailed", departTime: "19:30", returnTime: "18:00",
        carrier: "BR", stops: 0, flightMinutes: 290, season: 0.85, seasonNote: "Mild, dry", priceLevel: "typical" }),
      inTaipei({ depart: "2027-03-12", ret: "2027-03-15", price: 1350, confidence: "detailed", departTime: "19:30", returnTime: "18:00",
        carrier: "BR", stops: 0, flightMinutes: 290, season: 0.85, seasonNote: "Mild, dry", priceLevel: "typical" }),
      inTaipei({ depart: "2027-03-26", ret: "2027-03-29", price: 1560, confidence: "detailed", departTime: "08:30", returnTime: "18:00",
        carrier: "CI", stops: 0, flightMinutes: 295, season: 0.8, seasonNote: "Spring showers", priceLevel: "high" }),
      inTaipei({ depart: "2027-05-28", ret: "2027-05-31", price: 1080, confidence: "detailed", departTime: "19:30", returnTime: "18:00",
        carrier: "BR", stops: 0, flightMinutes: 290, season: 0.85, seasonNote: "Mango season", priceLevel: "low" }),
    ],
  };

  const iceland: Trip = {
    id: "iceland",
    name: "Iceland",
    countryCode: "IS",
    airports: ["KEF"],
    activity: "city",
    hue: "stone",
    lengths: [8, 9, 10],
    earliest: "2027-09-01",
    latest: "2027-10-31",
    cabin: "economy",
    maxStops: 1,
    status: "watching",
    fetchedAt: hoursAgo(now, 3),
    priced: [],
    noFaresReason: "None of your airlines fly SIN–KEF in these dates, even with 2 stops.",
    airlineIdeas: [
      { codes: ["BA"], with: ["SQ"], price: 1840, stops: 1 },
      { codes: ["SK"], with: ["SQ"], price: 1910, stops: 1 },
      { codes: ["DL"], with: ["KE"], alliance: "SkyTeam", price: 2630, stops: 2 },
    ],
  };

  const hongKong: Trip = {
    id: "hong-kong",
    name: "Hong Kong",
    countryCode: "HK",
    localName: "香港",
    airports: ["HKG"],
    activity: "food",
    hue: "olive",
    lengths: [4],
    earliest: "2026-12-25",
    latest: "2026-12-28",
    cabin: "economy",
    maxStops: 1,
    status: "booked",
    fetchedAt: hoursAgo(now, 30),
    priced: [],
    booking: { depart: "2026-12-25", ret: "2026-12-28", carrier: "CX", outTime: "08:05", backTime: "20:30", paid: 468, destinationCode: "HKG" },
  };

  return [japan, korea, taiwan, iceland, hongKong];
}

export const PAST_TRIPS: PastTrip[] = [
  { name: "Taiwan", hue: "mustard", activity: "food", month: "Mar", spent: 520, daysOff: 4, leave: 1 },
  { name: "Korea", hue: "sky", activity: "city", month: "May", spent: 760, daysOff: 5, leave: 2 },
  { name: "Japan", hue: "red", activity: "hiking", month: "Jul", spent: 1140, daysOff: 7, leave: 3 },
  { name: "Türkiye", hue: "tomato", activity: "city", month: "Sep", spent: 1180, daysOff: 6, leave: 2 },
  { name: "Vietnam", hue: "olive", activity: "beach", month: "Oct", spent: 340, daysOff: 4, leave: 1 },
];

export function buildUpdates(now: Date): Update[] {
  return [
    { id: "u1", kind: "good-price", tripId: "japan", title: "Good price for Japan", body: "Your No.1 window (Fri 19 – Thu 25 Nov) dropped to", highlight: "S$1,180", at: hoursAgo(now, 2), unread: true },
    { id: "u2", kind: "confirmed", tripId: "japan", title: "Fare confirmed", body: "Cathay, Fri 19 Nov: S$1,262 bookable at 14:02, S$82 above the screened price.", at: hoursAgo(now, 4), unread: true },
    { id: "u3", kind: "new-leader", tripId: "korea", title: "New No.1 for Korea", body: "Sat 16 – Fri 22 Jan moved up: same leave, S$140 cheaper than the old leader.", at: hoursAgo(now, 50), unread: false },
    { id: "u4", kind: "stale", tripId: "taiwan", title: "Taiwan prices are 3 days old", body: "The daily refresh failed. Rankings use the last good prices.", at: hoursAgo(now, 60), unread: false },
    { id: "u5", kind: "holidays", title: "2028 public holidays are out", body: "Leave counts updated; 2 trips re-ranked.", at: hoursAgo(now, 90), unread: false },
  ];
}

/** Example intake transcript (requirements.md "Chat flow"). Shown in sample-data mode only. */
export const INTAKE_CHAT: ChatMessage[] = [
  { role: "me", text: "A week in Tokyo with my parents, May, June or autumn. Just wandering" },
  { role: "claude", text: "I've added Mum and Dad, so milder dates rank higher. Is this right?" },
];

/** The trip that chat works out. */
export const INTAKE_TRIP: TripSoFar = {
  name: "Tokyo", countryCode: "JP", airports: [{ city: "Tokyo", code: "HND" }, { city: "Tokyo", code: "NRT" }], activity: "city",
  minDays: 7, maxDays: 9, months: [5, 6, 9, 10], dates: null, cabin: null, maxStops: null, maxLeave: null,
  people: SAMPLE_PEOPLE.filter((p) => p.ageGroup === "senior").map(mentionOf),
};

export const TRIP_CHAT: Record<string, ChatMessage[]> = {
  japan: [
    { role: "me", text: "What if I can only take 3 leave days?" },
    {
      role: "claude",
      text: "Then No.1 drops out (it needs 4). Fri 12 – Tue 16 Nov (2 leave) moves up to first, and Sat 20 – Wed 24 Nov (3 leave, 5 days off) joins the top 3. Set a 3-day leave cap on this trip?",
      quickReplies: ["Set cap", "Just show me"],
    },
  ],
};
