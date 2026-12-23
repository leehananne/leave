import { AIRLINES, airlineKey, airlineOf, MERGED, type Alliance } from "./airlines";

/**
 * The airlines a person flies (domain-rules.md §3, D-004, D-021). They all start off; only the person turns them on.
 * Filtered on the OPERATING carrier of every segment.
 */

export interface Segment {
  from: string;
  to: string;
  marketing: string;
  operating: string;
  departs: string; // ISO datetime, local
  arrives: string;
}

/** A saved list as the picker shows it: merged airlines under one code, no repeats, nothing the catalogue doesn't have. */
export function cleanAllowlist(codes: string[]): string[] {
  return [...new Set(codes.map(airlineKey))].filter((c) => c in AIRLINES);
}

/** The codes flights can carry for these airlines: "KE" also covers "OZ". */
export function flightCodes(allowlist: string[]): string[] {
  const picked = cleanAllowlist(allowlist);
  return [...picked, ...Object.keys(MERGED).filter((c) => picked.includes(MERGED[c]))];
}

export function isAllowed(code: string, allowlist: string[]): boolean {
  return flightCodes(allowlist).includes(code);
}

/** An itinerary is valid only if every segment is operated by an airline the person picked. */
export function itineraryAllowed(segments: Segment[], allowlist: string[]): boolean {
  return segments.length > 0 && segments.every((s) => isAllowed(s.operating, allowlist));
}

export function hasCodeshare(segments: Segment[]): boolean {
  return segments.some((s) => s.marketing !== s.operating);
}

export function bagsExtra(segments: Segment[]): boolean {
  return segments.some((s) => airlineOf(s.operating)?.bagsExtra);
}

/** The alliance flying every segment, for miles and status; undefined when they differ or have none. */
export function sharedAlliance(segments: Pick<Segment, "operating">[]): Alliance | undefined {
  const first = segments[0] && airlineOf(segments[0].operating)?.alliance;
  return first && segments.every((s) => airlineOf(s.operating)?.alliance === first) ? first : undefined;
}
