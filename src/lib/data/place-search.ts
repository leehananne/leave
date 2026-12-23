import { METROS } from "./metros";
import { fold, PLACES, type Place } from "./places";

/**
 * The destination search (D-021): every airport with scheduled flights, by country, city or airport name, or code.
 * The names are about 100 KB, so they load when the search is first needed (`loadPlaces`). Rebuild them with
 * scripts/airports.mjs.
 */
export interface Airport {
  code: string;
  /** "Heathrow"; empty when it's just the city's name. */
  name: string;
}

export interface CityAirports {
  label: string;
  countryCode: string;
  country: string;
  /** The main one first. */
  airports: Airport[];
}

export interface PlaceIndex {
  cities: CityAirports[];
  countries: { code: string; name: string; names: string[] }[];
}

/** What a search shows. `heading` when it's a country or region: its cities, to pick several from. */
export interface PlaceResults {
  heading?: string;
  /** Countries that match so far, to choose between. */
  countries: string[];
  /** `only`: the search was for this airport, not its city. */
  cities: { city: CityAirports; only?: string }[];
  /** Matches not shown. */
  more: number;
}

const COUNTRY_ALIASES: Record<string, string[]> = {
  AE: ["UAE", "Emirates"], BQ: ["Bonaire"], CD: ["DRC", "Congo"], CI: ["Ivory Coast"], CV: ["Cabo Verde"], CZ: ["Czechia"], GB: ["UK", "Great Britain", "Britain", "England", "Scotland", "Wales", "Northern Ireland"],
  MK: ["Macedonia"], MM: ["Burma"], NL: ["Holland"], NZ: ["NZ"], PF: ["Tahiti"], TL: ["East Timor"], TR: ["Türkiye"], US: ["USA", "America", "United States of America"], VA: ["Vatican"],
};

/** Places people name that aren't a country or a city, with the airports for them. */
const REGIONS: [string, string][] = [
  ["Hokkaido", "CTS OKD HKD AKJ KUH MMB OBO"], ["Kyushu", "FUK KOJ KMJ NGS OIT KMI KKJ"], ["Niseko", "CTS"], ["Hawaii", "HNL OGG KOA LIH ITO"], ["Alaska", "ANC FAI JNU"],
  ["Tasmania", "HBA LST"], ["Borneo", "BKI KCH BPN"], ["Sicily", "CTA PMO"], ["Sardinia", "CAG OLB AHO"], ["Tuscany", "FLR PSA"], ["Amalfi Coast", "NAP"], ["Crete", "HER CHQ"],
  ["Canary Islands", "TFS LPA ACE FUE"], ["Majorca", "PMI"], ["Mallorca", "PMI"], ["Andalusia", "AGP SVQ GRX"], ["Azores", "PDL TER"], ["Madeira", "FNC"], ["Algarve", "FAO"],
  ["Corsica", "AJA BIA"], ["Provence", "MRS NCE"], ["Normandy", "CFR DOL"], ["Lapland", "RVN KTT IVL"], ["Lofoten", "LKN SVJ EVE"], ["Bavaria", "MUC NUE"], ["Cappadocia", "NAV ASR"],
  ["Kerala", "COK TRV CCJ"], ["Rajasthan", "JAI UDR JDH"], ["Kashmir", "SXR"], ["Angkor Wat", "SAI"], ["Machu Picchu", "CUZ"], ["Patagonia", "BRC FTE USH"], ["Yucatan", "CUN MID"],
  ["Balearic Islands", "PMI IBZ MAH"], ["Swiss Alps", "ZRH GVA"], ["Yunnan", "KMG DLU LJG JHG"], ["Bavarian Alps", "MUC"], ["Pattaya", "UTP BKK"], ["Komodo", "LBJ"],
];

/** Rows shown for a country or region, and for anything else. */
const MOST_IN_COUNTRY = 40, MOST = 12;

/** As typed or as spelled: no accents, case or punctuation, and "Saint" the same as "St". */
const key = (s: string) => fold(fold(s).replace(/[.'’]/g, "").replace(/[-–/,]/g, " ")).replace(/\bsaint\b/g, "st");
const starts = (name: string, q: string) => key(name).startsWith(q);
const hasWord = (name: string, q: string) => ` ${key(name)}`.includes(` ${q}`);

/** The index from airport-names.json: { "JP": "Japan;HND|Tokyo|Haneda|l;…" }, sizes b (busy), l, m and s. */
export function buildIndex(names: Record<string, string>): PlaceIndex {
  const cities: (CityAirports & { rank: number })[] = [], countries: PlaceIndex["countries"] = [];
  const order = Object.keys(names).sort((a, b) => rankIn(PLACES.map((p) => p.countryCode), a) - rankIn(PLACES.map((p) => p.countryCode), b));
  for (const code of order) {
    const [official, ...rows] = names[code].split(";");
    const listed = PLACES.find((p) => p.countryCode === code);
    const country = listed?.name ?? official;
    countries.push({ code, name: country, names: [country, official, ...(listed?.aliases ?? []), ...(COUNTRY_ALIASES[code] ?? [])] });
    const byCity = new Map<string, CityAirports & { rank: number }>();
    for (const row of rows) {
      const [iata, label, name, size] = row.split("|");
      const city = byCity.get(label) ?? { label, countryCode: code, country, airports: [], rank: 9 };
      const metro = METROS.find((m) => m.codes.includes(iata));
      // Cities in the app's own list first, then the biggest airports.
      const at = rankIn(listed?.cities.map((c) => c.label) ?? [], label);
      city.rank = Math.min(city.rank, listed && at < listed.cities.length ? at / 100 : metro ? 1 : 2 + "blms".indexOf(size));
      city.airports.push({ code: iata, name });
      byCity.set(label, city);
    }
    for (const c of byCity.values()) {
      const main = METROS.find((m) => m.codes.includes(c.airports[0].code))?.codes ?? rows.map((r) => r.split("|")).sort((a, b) => "blms".indexOf(a[3]) - "blms".indexOf(b[3])).map((r) => r[0]);
      c.airports.sort((a, b) => rankIn(main, a.code) - rankIn(main, b.code));
    }
    cities.push(...[...byCity.values()].sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label)));
  }
  return { cities: cities.sort((a, b) => Math.floor(a.rank) - Math.floor(b.rank)), countries };
}

const rankIn = (list: string[], x: string) => (list.includes(x) ? list.indexOf(x) : list.length);

let loading: Promise<PlaceIndex> | undefined;
export const loadPlaces = (): Promise<PlaceIndex> =>
  (loading ??= import("./airport-names.json").then((m) => buildIndex(m.default)).catch((e) => {
    loading = undefined; // so the next look tries again
    throw e;
  }));

/** `home` is left out: a trip can't go where it starts. */
export function searchPlaces(index: PlaceIndex, query: string, home: string): PlaceResults {
  const q = key(query);
  const nothing: PlaceResults = { countries: [], cities: [], more: 0 };
  if (!q) return nothing;
  const cities = index.cities.filter((c) => !c.airports.some((a) => a.code === home));

  const list = (heading: string, found: CityAirports[]): PlaceResults =>
    ({ heading, countries: [], cities: found.slice(0, MOST_IN_COUNTRY).map((city) => ({ city })), more: Math.max(0, found.length - MOST_IN_COUNTRY) });

  const regions = REGIONS.filter(([name]) => (q.length >= 4 ? starts(name, q) : key(name) === q));
  if (regions.length === 1) {
    const codes = regions[0][1].split(" ");
    return list(regions[0][0], codes.flatMap((c) => cities.find((x) => x.airports.some((a) => a.code === c)) ?? []).filter((c, i, all) => all.indexOf(c) === i));
  }

  const inCountry = (code: string) => cities.filter((c) => c.countryCode === code);
  const countries = index.countries.filter((c) => c.names.some((n) => (q.length >= 2 ? starts(n, q) : false)) && inCountry(c.code).length > 0);
  const exact = countries.find((c) => c.names.some((n) => key(n) === q));
  const elsewhere = cities.some((c) => starts(c.label, q) && c.countryCode !== countries[0]?.code);
  const country = exact ?? (countries.length === 1 && q.length >= 3 && !elsewhere ? countries[0] : undefined);
  if (country) return list(country.name, inCountry(country.code));

  // City names first, then a code, then a later word of the city ("York"), then the airport's own name ("Haneda").
  const found = cities.flatMap((city) => {
    if (starts(city.label, q)) return { city, score: 0 };
    const several = city.airports.length > 1;
    const code = city.airports.find((a) => a.code.toLowerCase() === q);
    if (code) return { city, only: several ? code.code : undefined, score: 1 };
    if (q.length >= 3 && hasWord(city.label, q)) return { city, score: 2 };
    const named = q.length >= 3 ? city.airports.filter((a) => hasWord(a.name, q)) : [];
    return named.length ? { city, only: several && named.length === 1 ? named[0].code : undefined, score: 3 } : [];
  }).sort((a, b) => a.score - b.score);
  return { countries: countries.slice(0, 3).map((c) => c.name), cities: found.slice(0, MOST).map(({ city, only }) => ({ city, only })), more: Math.max(0, found.length - MOST) };
}

/** Part of a trip's destination: a city with all its airports, or one airport. */
export interface Picked {
  /** "London · all airports", "Tokyo · HND". */
  label: string;
  city: string;
  codes: string[];
}

/** The city an airport serves. Before the names load, only the app's own cities are known. */
function cityFor(code: string, index?: PlaceIndex): { label: string; codes: string[] } {
  const c = index?.cities.find((x) => x.airports.some((a) => a.code === code));
  if (c) return { label: c.label, codes: c.airports.map((a) => a.code) };
  const m = METROS.find((x) => x.codes.includes(code));
  return m ? { label: m.name, codes: m.codes } : PLACES.flatMap((p) => p.cities).find((x) => x.codes.includes(code)) ?? { label: code, codes: [code] };
}

/** A trip's airports as the person picked them, in that order. */
export function picksOf(codes: string[], index?: PlaceIndex): Picked[] {
  const picks: Picked[] = [], taken = new Set<string>();
  for (const code of codes) {
    if (taken.has(code)) continue;
    const city = cityFor(code, index);
    const all = city.codes.length > 1 && city.codes.every((c) => codes.includes(c));
    const own = all ? city.codes : [code];
    own.forEach((c) => taken.add(c));
    picks.push({ city: city.label, codes: own, label: all ? `${city.label} · all airports` : city.label === code ? code : `${city.label} · ${code}` });
  }
  return picks;
}

/** Where the trip in the form goes. */
export interface Destination {
  countryCode: string;
  codes: string[];
  /** The country or region searched to pick them, which names the trip: "Japan", "Hokkaido". */
  via?: string;
  /** A saved trip's own name, kept until its airports change. */
  name?: string;
  localName?: string;
}

/** After tapping a city (`code` unset: all its airports) or one airport. A trip has one country, so another one starts over. */
export function pick(d: Destination | undefined, city: Pick<CityAirports, "countryCode" | "airports">, code?: string, via?: string): Destination | undefined {
  const all = city.airports.map((a) => a.code), tapped = code ? [code] : all;
  if (d?.countryCode !== city.countryCode) return { countryCode: city.countryCode, codes: tapped, via };
  const whole = all.every((c) => d.codes.includes(c));
  const rest = d.codes.filter((c) => !all.includes(c)), chosen = all.filter((c) => d.codes.includes(c));
  // From the whole city, one airport narrows it to that one. Otherwise a tap switches what's tapped on or off.
  const next = code && whole && all.length > 1 ? [code]
    : code ? (chosen.includes(code) ? chosen.filter((c) => c !== code) : all.filter((c) => c === code || chosen.includes(c)))
    : whole ? [] : all;
  const codes = [...rest, ...next];
  return codes.length ? { countryCode: d.countryCode, localName: d.localName, codes, via: d.via === via ? via : undefined } : undefined;
}

/** The destination as the place a trip is drafted for, and the trip's name: what was searched, the one city, or the country. */
export function placeFor(d: Destination, index?: PlaceIndex): { place: Place; name: string } {
  const listed = PLACES.find((p) => p.countryCode === d.countryCode);
  const picks = picksOf(d.codes, index), cities = [...new Set(picks.map((p) => p.city))];
  const country = listed?.name ?? index?.countries.find((c) => c.code === d.countryCode)?.name ?? cities[0];
  return {
    place: { name: country, countryCode: d.countryCode, localName: d.localName ?? listed?.localName, cities: picks.map((p) => ({ label: p.label, codes: p.codes })) },
    name: d.name ?? d.via ?? (cities.length === 1 ? cities[0] : country),
  };
}
