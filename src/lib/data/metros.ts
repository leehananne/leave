/**
 * Cities with several airports, for "all London airports" in the place search and for the fare calendar (D-021).
 * `searchId` is the city's Google Knowledge Graph ID (Wikidata P646). The Calendar API takes it in place of an airport,
 * so a whole city costs one search instead of one per airport (checked live for London, 23 Dec 2026).
 * Codes are the airports with scheduled flights (airports.json), the main long-haul one first.
 */
export interface Metro {
  name: string;
  countryCode: string;
  codes: string[];
  searchId?: string;
}

const metro = (name: string, countryCode: string, codes: string, searchId?: string): Metro => ({ name, countryCode, codes: codes.split(" "), searchId });

export const METROS: Metro[] = [
  metro("Tokyo", "JP", "HND NRT", "/m/07dfk"),
  metro("Osaka", "JP", "KIX ITM UKB", "/m/0dqyw"),
  metro("Sapporo", "JP", "CTS OKD", "/m/0gp5l6"),
  metro("Seoul", "KR", "ICN GMP", "/m/0hsqf"),
  metro("Taipei", "TW", "TPE TSA", "/m/0ftkx"),
  metro("Shanghai", "CN", "PVG SHA", "/m/06wjf"),
  metro("Beijing", "CN", "PEK PKX", "/m/01914"),
  metro("Bangkok", "TH", "BKK DMK", "/m/0fn2g"),
  metro("Jakarta", "ID", "CGK HLP", "/m/044rv"),
  metro("Kuala Lumpur", "MY", "KUL SZB"),
  metro("Melbourne", "AU", "MEL AVV", "/m/0chgzm"),
  metro("London", "GB", "LHR LGW STN LTN LCY SEN", "/m/04jpl"),
  metro("Paris", "FR", "CDG ORY BVA", "/m/05qtj"),
  metro("Rome", "IT", "FCO CIA", "/m/06c62"),
  metro("Milan", "IT", "MXP LIN BGY", "/m/0947l"),
  metro("Istanbul", "TR", "IST SAW", "/m/09949m"),
  metro("Stockholm", "SE", "ARN BMA NYO VST", "/m/06mxs"),
  metro("Moscow", "RU", "SVO DME VKO ZIA", "/m/04swd"),
  metro("Dubai", "AE", "DXB DWC", "/m/01f08r"),
  metro("Tehran", "IR", "IKA THR", "/m/0ftlx"),
  metro("New York", "US", "JFK EWR LGA", "/m/02_286"),
  metro("Los Angeles", "US", "LAX BUR SNA ONT LGB", "/m/030qb3t"),
  metro("San Francisco", "US", "SFO OAK SJC", "/m/0d6lp"),
  metro("Washington", "US", "IAD DCA BWI", "/m/0rh6k"),
  metro("Chicago", "US", "ORD MDW", "/m/01_d4"),
  metro("Houston", "US", "IAH HOU", "/m/03l2n"),
  metro("Dallas", "US", "DFW DAL", "/m/0f2rq"),
  metro("Toronto", "CA", "YYZ YTZ YHM", "/m/0h7h6"),
  metro("Montreal", "CA", "YUL YHU", "/m/052p7"),
  metro("São Paulo", "BR", "GRU CGH VCP", "/m/022pfm"),
  metro("Rio de Janeiro", "BR", "GIG SDU", "/m/06gmr"),
  metro("Buenos Aires", "AR", "EZE AEP", "/m/01ly5m"),
];

/** One place a fare calendar is searched for: a whole city, or an airport. */
export interface SearchPoint {
  /** What the Calendar API gets: the city's ID or the airport's code. */
  id: string;
  /** For messages: "London", "KIX". */
  label: string;
  airports: string[];
}

/** A trip's airports as calendar searches: every airport of a city together is one, any others are one each. */
export function searchPoints(airports: string[]): SearchPoint[] {
  const points: SearchPoint[] = [];
  const left = new Set(airports);
  for (const code of airports) {
    if (!left.has(code)) continue;
    const city = METROS.find((m) => m.searchId && m.codes.includes(code) && m.codes.every((c) => left.has(c)));
    const taken = city ? city.codes : [code];
    taken.forEach((c) => left.delete(c));
    points.push(city ? { id: city.searchId!, label: city.name, airports: taken } : { id: code, label: code, airports: taken });
  }
  return points;
}

/** The airport to fall back on when a city's calendar comes back empty; the code itself for an airport. */
export const mainAirport = (id: string) => METROS.find((m) => m.searchId === id)?.codes[0] ?? id;
