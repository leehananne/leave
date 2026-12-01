/** Airline allowlist (domain-rules.md §3, D-004, D-008). Filtered on the OPERATING carrier of every segment. */

export const AIRLINES: Record<string, string> = {
  SQ: "Singapore Airlines", TR: "Scoot", CX: "Cathay Pacific", BR: "EVA Air", CI: "China Airlines",
  KE: "Korean Air", OZ: "Asiana", NH: "ANA", JL: "Japan Airlines", QR: "Qatar Airways", EK: "Emirates",
  EY: "Etihad", TK: "Turkish Airlines", KL: "KLM", AF: "Air France", LH: "Lufthansa", LX: "SWISS",
  OS: "Austrian", AY: "Finnair",
};

/** Always refused, even if added to the allowlist by mistake. */
export const EXCLUDED = new Set(["CA", "MU", "CZ", "HU", "3U", "MF", "ZH", "HO", "BA", "AA", "QF", "VS"]);

/** Low-cost carriers whose fares usually exclude checked bags → flagged "Bags extra". */
export const BAGS_EXTRA = new Set(["TR"]);

export interface Segment {
  from: string;
  to: string;
  marketing: string;
  operating: string;
  departs: string; // ISO datetime, local
  arrives: string;
}

export function isAllowed(code: string, allowlist: string[]): boolean {
  return !EXCLUDED.has(code) && allowlist.includes(code);
}

/** An itinerary is valid only if every segment is operated by an allowlisted airline. */
export function itineraryAllowed(segments: Segment[], allowlist: string[]): boolean {
  return segments.length > 0 && segments.every((s) => isAllowed(s.operating, allowlist));
}

export function hasCodeshare(segments: Segment[]): boolean {
  return segments.some((s) => s.marketing !== s.operating);
}

export function bagsExtra(segments: Segment[]): boolean {
  return segments.some((s) => BAGS_EXTRA.has(s.operating));
}

/** Short names for tight UI ("Book on Cathay"). */
const SHORT: Record<string, string> = { CX: "Cathay", SQ: "SIA", BR: "EVA", TK: "Turkish", QR: "Qatar", EY: "Etihad" };
export function airlineShort(code: string): string {
  return SHORT[code] ?? AIRLINES[code] ?? code;
}

export function airlineName(code: string): string {
  return AIRLINES[code] ?? code;
}
