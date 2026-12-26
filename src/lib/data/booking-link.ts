import { SOLO, type RankedWindow, type Seats } from "@/lib/domain";
import type { Trip } from "./types";

/** "3 adults and 1 child", as Google Flights counts them. */
export function whoFlies(seats: Seats = SOLO): string {
  const infants = seats.infantsSeat + seats.infantsLap;
  const who = [
    `${seats.adults} adult${seats.adults === 1 ? "" : "s"}`,
    seats.children && `${seats.children} child${seats.children === 1 ? "" : "ren"}`,
    infants && `${infants} infant${infants === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return who.length < 2 ? who.join("") : `${who.slice(0, -1).join(", ")} and ${who.at(-1)}`;
}

/** A Google Flights search for a window's dates and people, into the airport its own flight lands at. */
export function googleFlightsLink(trip: Pick<Trip, "origin" | "airports" | "seats">, w: Pick<RankedWindow, "depart" | "ret" | "segments">): string {
  const alone = whoFlies(trip.seats) === whoFlies();
  const to = w.segments?.at(-1)?.to ?? trip.airports[0];
  const q = `Flights from ${trip.origin ?? "SIN"} to ${to} on ${w.depart} through ${w.ret}${alone ? "" : ` for ${whoFlies(trip.seats)}`}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`;
}
