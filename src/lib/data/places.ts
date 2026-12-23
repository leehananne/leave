import type { Activity, Trip } from "./types";

/**
 * Where a trip can go: countries a short or medium hop from Singapore, with the airports each city resolves to.
 * Typing a country preselects its first two cities; typing a city (or an alias such as Bali) preselects that one.
 * Hand-kept. The chat intake (src/lib/intake) covers anywhere else.
 */
export interface City {
  label: string;
  codes: string[];
}

export interface Place {
  name: string;
  countryCode: string;
  /** The country's own name, for the stamp. */
  localName?: string;
  aliases?: string[];
  cities: City[];
}

export const PLACES: Place[] = [
  { name: "Japan", countryCode: "JP", localName: "日本", cities: [
    { label: "Tokyo", codes: ["HND", "NRT"] }, { label: "Osaka", codes: ["KIX"] }, { label: "Sapporo", codes: ["CTS"] },
    { label: "Fukuoka", codes: ["FUK"] }, { label: "Nagoya", codes: ["NGO"] }, { label: "Okinawa", codes: ["OKA"] },
  ] },
  { name: "Korea", countryCode: "KR", localName: "한국", aliases: ["South Korea"], cities: [
    { label: "Seoul", codes: ["ICN"] }, { label: "Busan", codes: ["PUS"] }, { label: "Jeju", codes: ["CJU"] },
  ] },
  { name: "Taiwan", countryCode: "TW", localName: "台灣", cities: [
    { label: "Taipei", codes: ["TPE"] }, { label: "Kaohsiung", codes: ["KHH"] },
  ] },
  { name: "Hong Kong", countryCode: "HK", localName: "香港", cities: [{ label: "Hong Kong", codes: ["HKG"] }] },
  { name: "China", countryCode: "CN", localName: "中国", cities: [
    { label: "Shanghai", codes: ["PVG"] }, { label: "Beijing", codes: ["PEK"] }, { label: "Guangzhou", codes: ["CAN"] },
  ] },
  { name: "Thailand", countryCode: "TH", localName: "ประเทศไทย", cities: [
    { label: "Bangkok", codes: ["BKK", "DMK"] }, { label: "Phuket", codes: ["HKT"] }, { label: "Chiang Mai", codes: ["CNX"] },
    { label: "Krabi", codes: ["KBV"] },
  ] },
  { name: "Vietnam", countryCode: "VN", localName: "Việt Nam", aliases: ["Viet Nam"], cities: [
    { label: "Ho Chi Minh City", codes: ["SGN"] }, { label: "Hanoi", codes: ["HAN"] }, { label: "Da Nang", codes: ["DAD"] },
    { label: "Phu Quoc", codes: ["PQC"] },
  ] },
  { name: "Indonesia", countryCode: "ID", cities: [
    { label: "Bali", codes: ["DPS"] }, { label: "Jakarta", codes: ["CGK"] },
  ] },
  { name: "Malaysia", countryCode: "MY", cities: [
    { label: "Kuala Lumpur", codes: ["KUL"] }, { label: "Penang", codes: ["PEN"] }, { label: "Kota Kinabalu", codes: ["BKI"] },
    { label: "Langkawi", codes: ["LGK"] },
  ] },
  { name: "Philippines", countryCode: "PH", cities: [
    { label: "Manila", codes: ["MNL"] }, { label: "Cebu", codes: ["CEB"] },
  ] },
  { name: "Sri Lanka", countryCode: "LK", cities: [{ label: "Colombo", codes: ["CMB"] }] },
  { name: "Maldives", countryCode: "MV", cities: [{ label: "Malé", codes: ["MLE"] }] },
  { name: "Nepal", countryCode: "NP", cities: [{ label: "Kathmandu", codes: ["KTM"] }] },
  { name: "Australia", countryCode: "AU", cities: [
    { label: "Sydney", codes: ["SYD"] }, { label: "Melbourne", codes: ["MEL"] }, { label: "Perth", codes: ["PER"] },
  ] },
  { name: "New Zealand", countryCode: "NZ", cities: [
    { label: "Auckland", codes: ["AKL"] }, { label: "Queenstown", codes: ["ZQN"] }, { label: "Christchurch", codes: ["CHC"] },
  ] },
];

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase().replace(/\s+/g, " ");

/** What the person typed, resolved: the place, the name to give the trip, and the cities to preselect. */
export interface PlaceMatch {
  place: Place;
  /** "Japan" for a country match, "Tokyo" for a city match. */
  name: string;
  preselect: string[];
}

export function findPlace(query: string): PlaceMatch | undefined {
  const q = fold(query);
  if (!q) return undefined;
  for (const place of PLACES) {
    if (fold(place.name) === q || place.aliases?.some((a) => fold(a) === q)) {
      return { place, name: place.name, preselect: place.cities.slice(0, 2).map((c) => c.label) };
    }
  }
  for (const place of PLACES) {
    const city = place.cities.find((c) => fold(c.label) === q || c.codes.some((code) => code.toLowerCase() === q));
    if (city) return { place, name: city.label, preselect: [city.label] };
  }
  return undefined;
}

/** A saved trip's place when it isn't in the list (added in the chat): its airports stand in for the cities. */
export function placeOf(t: Pick<Trip, "name" | "countryCode" | "localName" | "airports">): Place {
  return { name: t.name, countryCode: t.countryCode, localName: t.localName, cities: t.airports.map((code) => ({ label: code, codes: [code] })) };
}

/** Airport codes for the picked cities, in catalogue order. */
export function airportsFor(place: Place, picked: string[]): string[] {
  return place.cities.filter((c) => picked.includes(c.label)).flatMap((c) => c.codes);
}

/** Cities whose airports are all in `airports` (to rebuild the picks when editing a saved trip). */
export function citiesFor(place: Place, airports: string[]): string[] {
  return place.cities.filter((c) => c.codes.every((code) => airports.includes(code))).map((c) => c.label);
}

/**
 * Best departure months (1–12) per activity and country. Hand-kept and deliberately short: where there's no entry,
 * the form asks for months instead of guessing. Season scores for ranking come later (architecture.md §1).
 */
interface Season {
  months: number[];
  note?: string;
}

export const BEST: Partial<Record<Activity, Record<string, Season>>> = {
  foliage: {
    JP: { months: [10, 11, 12], note: "Foliage in Japan usually peaks mid-Nov to early Dec." },
    KR: { months: [10, 11], note: "Korean autumn colour usually peaks from mid-Oct to early Nov." },
    CN: { months: [10, 11] },
    NZ: { months: [4, 5] },
  },
  skiing: {
    JP: { months: [1, 2], note: "Powder is usually best from mid-Jan to late Feb." },
    KR: { months: [1, 2] },
    NZ: { months: [7, 8] },
    AU: { months: [7, 8] },
  },
  beach: {
    TH: { months: [12, 1, 2, 3], note: "The Andaman coast (Phuket, Krabi) is driest from Dec to Mar." },
    ID: { months: [5, 6, 7, 8, 9], note: "Bali's dry season runs roughly May to Sep." },
    PH: { months: [1, 2, 3, 4] },
    MV: { months: [1, 2, 3, 4] },
  },
  hiking: {
    JP: { months: [7, 8, 9], note: "The Japan Alps trails are usually open from July to September." },
    NP: { months: [10, 11] },
    NZ: { months: [12, 1, 2, 3] },
  },
};

export function bestSeason(activity: Activity, countryCode: string): Season | undefined {
  return BEST[activity]?.[countryCode];
}
