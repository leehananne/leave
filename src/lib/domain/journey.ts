import type { Segment } from "./allowlist";

export interface Wait {
  /** Between landing and the next departure. Both are local times at the same place. */
  minutes: number;
  from: string;
  /** Differs from `from` when the next flight leaves from another airport. */
  to: string;
}

const clock = (local: string) => Date.parse(`${local.slice(0, 16).replace(" ", "T")}Z`);

/** The wait before each flight after the first. */
export function waits(segments: Segment[]): Wait[] {
  return segments.slice(1).map((next, i) => ({ minutes: Math.round((clock(next.departs) - clock(segments[i].arrives)) / 60_000), from: segments[i].to, to: next.from }));
}

/** Why a trip shows more stops than it allows (D-021). */
export function widenedNote(allowed: number, shown: number): string {
  const nothing = allowed === 0 ? "Nothing direct" : `Nothing with ${allowed} stop${allowed > 1 ? "s" : ""}`;
  return `${nothing} on your airlines, so these have ${shown - allowed > 1 ? "up to " : ""}${allowed === 0 ? `${shown} stop${shown > 1 ? "s" : ""}` : shown}.`;
}
