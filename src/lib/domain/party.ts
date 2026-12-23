import { wants, type Person } from "./people";

/** Google Flights' passenger counts for one search. The person themselves is one adult. */
export interface Seats {
  adults: number;
  children: number;
  infantsSeat: number;
  infantsLap: number;
}

export const SOLO: Seats = { adults: 1, children: 0, infantsSeat: 0, infantsLap: 0 };
/** Google Flights takes at most this many passengers per search. */
export const MAX_PARTY = 9;

export const headcount = (s: Seats): number => s.adults + s.children + s.infantsSeat + s.infantsLap;
export const isSolo = (s: Seats | undefined): boolean => !s || headcount(s) === 1;

/** The seats for the person plus `others`. Teens and seniors pay adult fares. Mirrors trips_party() in migration 0007. */
export function seatsFor(others: Person[]): Seats {
  const going = others.filter((p) => !p.isMe);
  const baby = (lap: boolean) => going.filter((p) => p.ageGroup === "baby" && p.onLap === lap).length;
  const children = going.filter((p) => p.ageGroup === "child").length;
  const infantsSeat = baby(false), infantsLap = baby(true);
  return { adults: 1 + going.length - children - infantsSeat - infantsLap, children, infantsSeat, infantsLap };
}

/** Why airlines wouldn't take this group on one booking, or undefined when they would. */
export function partyProblem(s: Seats): string | undefined {
  if (headcount(s) > MAX_PARTY) return `One search covers up to ${MAX_PARTY} people. Leave ${headcount(s) - MAX_PARTY} out, or make a second trip.`;
  if (s.infantsLap > s.adults) return "Each baby on a lap needs their own adult. Give one a seat, or bring another adult.";
  return undefined;
}

/** What ranking needs to know about who's going. Only the person's own leave counts, so nobody else's is here. */
export interface Party {
  size: number;
  /** Who the weather matters to; empty when it doesn't, or when it's switched off for this trip. */
  mild: Person[];
  /** Who stops and long flights count more for. */
  easy: Person[];
}

export function partyOf(trip: { people?: string[]; seats?: Seats; mildMonths?: boolean }, people: Person[]): Party {
  const going = companionsOf(trip, people);
  return {
    size: headcount(trip.seats ?? SOLO),
    mild: trip.mildMonths === false ? [] : going.filter((p) => wants(p, "mildMonths")),
    easy: going.filter((p) => wants(p, "easyJourneys")),
  };
}

/** The people on a trip besides the person themselves, in the order they were saved. */
export const companionsOf = (trip: { people?: string[] }, people: Person[]): Person[] =>
  people.filter((p) => !p.isMe && trip.people?.includes(p.id));
