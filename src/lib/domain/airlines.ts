/**
 * The airlines a person can pick from (domain-rules.md §3, D-021, D-032): every passenger airline flying from Changi, plus
 * the long-haul ones that connect onwards. An airline missing here can never be turned on, so every fare it flies is
 * dropped. Alliances as of December 2026.
 */

export const ALLIANCES = ["Star Alliance", "Oneworld", "SkyTeam"] as const;
export type Alliance = (typeof ALLIANCES)[number];

export interface Airline {
  code: string;
  name: string;
  alliance?: Alliance;
  /** Another airline that comes with it (MERGED). */
  includes?: string;
  /** Low-cost carriers, whose fares usually exclude checked bags. */
  bagsExtra?: boolean;
}

const [STAR, ONE, SKY] = ALLIANCES;
const airline = (code: string, name: string, alliance?: Alliance, more?: Pick<Airline, "includes" | "bagsExtra">): Airline => ({ code, name, alliance, ...more });
const LOW_COST = { bagsExtra: true };

/** In the order the picker shows them. Each one has a logo in public/airlines. */
export const AIRLINE_REGIONS: { region: string; airlines: Airline[] }[] = [
  { region: "Singapore", airlines: [
    airline("SQ", "Singapore Airlines", STAR), airline("TR", "Scoot", undefined, LOW_COST),
  ] },
  { region: "East Asia", airlines: [
    airline("CX", "Cathay Pacific", ONE), airline("BR", "EVA Air", STAR), airline("CI", "China Airlines", SKY),
    airline("KE", "Korean Air", SKY, { includes: "Asiana" }), airline("NH", "ANA", STAR), airline("JL", "Japan Airlines", ONE),
    airline("JX", "Starlux"), airline("NX", "Air Macau"),
    airline("MM", "Peach", undefined, LOW_COST), airline("ZG", "ZIPAIR", undefined, LOW_COST),
    airline("7C", "Jeju Air", undefined, LOW_COST), airline("TW", "T'way Air", undefined, LOW_COST),
  ] },
  { region: "Mainland China", airlines: [
    airline("CA", "Air China", STAR), airline("MU", "China Eastern", SKY), airline("CZ", "China Southern"), airline("HU", "Hainan Airlines"),
    airline("MF", "XiamenAir", SKY), airline("ZH", "Shenzhen Airlines", STAR), airline("3U", "Sichuan Airlines"), airline("HO", "Juneyao Air"),
    airline("FM", "Shanghai Airlines", SKY), airline("SC", "Shandong Airlines"), airline("GJ", "Loong Air"), airline("OQ", "Chongqing Airlines"),
    airline("GS", "Tianjin Airlines"), airline("9C", "Spring Airlines", undefined, LOW_COST), airline("AQ", "9 Air", undefined, LOW_COST),
    airline("PN", "West Air", undefined, LOW_COST),
  ] },
  { region: "Southeast Asia", airlines: [
    airline("MH", "Malaysia Airlines", ONE), airline("TG", "Thai Airways", STAR), airline("VN", "Vietnam Airlines", SKY),
    airline("GA", "Garuda Indonesia", SKY), airline("PR", "Philippine Airlines"), airline("PG", "Bangkok Airways"),
    airline("BI", "Royal Brunei"), airline("OD", "Batik Air Malaysia"), airline("ID", "Batik Air"), airline("IP", "Pelita Air"),
    airline("8M", "Myanmar Airways International"), airline("UB", "Myanmar National Airlines"),
    airline("AK", "AirAsia", undefined, LOW_COST), airline("FD", "Thai AirAsia", undefined, LOW_COST),
    airline("VJ", "VietJet Air", undefined, LOW_COST), airline("5J", "Cebu Pacific", undefined, LOW_COST),
    airline("SL", "Thai Lion Air", undefined, LOW_COST), airline("QG", "Citilink", undefined, LOW_COST),
    airline("8B", "TransNusa", undefined, LOW_COST),
  ] },
  { region: "South Asia", airlines: [
    airline("UL", "SriLankan", ONE), airline("AI", "Air India", STAR), airline("BG", "Biman Bangladesh"), airline("BS", "US-Bangla"),
    airline("KB", "Drukair"), airline("6E", "IndiGo", undefined, LOW_COST), airline("IX", "Air India Express", undefined, LOW_COST),
  ] },
  { region: "Middle East, Türkiye and Africa", airlines: [
    airline("QR", "Qatar Airways", ONE), airline("EK", "Emirates"), airline("EY", "Etihad"), airline("TK", "Turkish Airlines", STAR),
    airline("GF", "Gulf Air"), airline("WY", "Oman Air", ONE), airline("MS", "EgyptAir", STAR), airline("ET", "Ethiopian", STAR),
    airline("SA", "South African Airways", STAR), airline("SV", "Saudia", SKY),
  ] },
  { region: "Europe", airlines: [
    airline("LH", "Lufthansa", STAR), airline("LX", "SWISS", STAR), airline("OS", "Austrian", STAR), airline("AF", "Air France", SKY),
    airline("KL", "KLM", SKY), airline("AY", "Finnair", ONE), airline("BA", "British Airways", ONE), airline("VS", "Virgin Atlantic", SKY),
    airline("IB", "Iberia", ONE), airline("TP", "TAP Air Portugal", STAR), airline("SK", "SAS", SKY), airline("AZ", "ITA Airways", STAR),
    airline("LO", "LOT Polish", STAR), airline("SN", "Brussels Airlines", STAR), airline("A3", "Aegean", STAR), airline("EI", "Aer Lingus"),
  ] },
  { region: "Americas", airlines: [
    airline("AC", "Air Canada", STAR), airline("UA", "United", STAR), airline("DL", "Delta", SKY), airline("AA", "American", ONE),
    airline("AS", "Alaska Airlines", ONE, { includes: "Hawaiian" }), airline("WS", "WestJet"), airline("B6", "JetBlue"), airline("BW", "Caribbean Airlines"),
  ] },
  { region: "Oceania", airlines: [
    airline("NZ", "Air New Zealand", STAR), airline("QF", "Qantas", ONE), airline("FJ", "Fiji Airways", ONE),
    airline("PX", "Air Niugini"), airline("SB", "Aircalin"), airline("JQ", "Jetstar", undefined, LOW_COST),
  ] },
];

const BY_CODE = new Map(AIRLINE_REGIONS.flatMap((r) => r.airlines).map((a) => [a.code, a]));

/** Airlines bought by another that flights still name: one choice covers both. Asiana joined Korean Air on 16 Dec 2026. */
export const MERGED: Record<string, string> = { OZ: "KE", HA: "AS" };

/** Every name by code, merged airlines included, for reading flight results. */
export const AIRLINES: Record<string, string> = {
  ...Object.fromEntries([...BY_CODE].map(([code, a]) => [code, a.name])), OZ: "Asiana", HA: "Hawaiian",
};

/** The airline to pick for a code: "OZ" → "KE". */
export const airlineKey = (code: string) => MERGED[code] ?? code;

export const airlineOf = (code: string): Airline | undefined => BY_CODE.get(airlineKey(code));

/** Short names for tight UI ("Book on Cathay"). */
const SHORT: Record<string, string> = {
  CX: "Cathay", SQ: "SIA", BR: "EVA", TK: "Turkish", QR: "Qatar", EY: "Etihad",
  "8M": "Myanmar Airways", UB: "Myanmar National", BG: "Biman", BS: "US-Bangla",
};

export const airlineShort = (code: string) => SHORT[code] ?? AIRLINES[code] ?? code;
export const airlineName = (code: string) => AIRLINES[code] ?? code;
