import { countLeave, diffDays, leaveOptions, monthShort, toDate, totalPrice, type ISODate, type LeaveResult, type RankedWindow, type Settings } from "@/lib/domain";
import { tripHue } from "./repo";
import type { Booking, PastTrip, Trip } from "./types";

/** Still being planned: watched, or paused. */
export const isWatched = (t: Pick<Trip, "status">) => t.status === "watching" || t.status === "paused";

/**
 * Whether a trip is over. Worked out from its return date, so nothing has to run on the day to move it; it stays
 * "booked" in the database, and its leave stays counted.
 */
export const isPast = (t: Pick<Trip, "status" | "booking">, today: ISODate) =>
  t.status === "past" || (t.status === "booked" && !!t.booking && t.booking.ret < today);

export const isBooked = (t: Pick<Trip, "status" | "booking">, today: ISODate) => t.status === "booked" && !isPast(t, today);

/** The trips still being planned, paused ones last. */
export function plannedTrips<T extends { trip: Pick<Trip, "status"> }>(trips: T[]): T[] {
  const planned = trips.filter((t) => isWatched(t.trip));
  return [...planned.filter((t) => t.trip.status !== "paused"), ...planned.filter((t) => t.trip.status === "paused")];
}

/** A booking filled in from one of the trip's windows, for the person to check. */
export function bookingFrom(trip: Pick<Trip, "airports">, w: RankedWindow): Booking {
  const landed = w.segments?.at(-1)?.to;
  return {
    depart: w.depart,
    ret: w.ret,
    destinationCode: landed && trip.airports.includes(landed) ? landed : trip.airports[0],
    carrier: w.carrier || undefined,
    outTime: w.departTime,
    paid: Math.round(totalPrice(w)),
  };
}

/** Longer than any trip the app can plan, so a mistyped year is caught before it takes a year of leave. */
const LONGEST = 60;

/** What's wrong with a booking, or null. */
export function bookingProblem(b: Pick<Booking, "depart" | "ret">): string | null {
  if (!b.depart || !b.ret) return "Add both dates.";
  const nights = diffDays(b.depart, b.ret);
  if (nights < 0) return "The return is before the departure.";
  if (nights >= LONGEST) return `That's ${nights + 1} days. Check the dates.`;
  return null;
}

/**
 * What each booked trip costs, by trip id. In order of departure, so special leave goes to the first trip that can use
 * it and the next one pays annual leave (D-025). `used` is what they took between them.
 */
export function bookedLeave(trips: Trip[], s: Settings): { leave: Map<string, LeaveResult>; used: Record<string, number> } {
  const leave = new Map<string, LeaveResult>();
  const used: Record<string, number> = {};
  const booked = trips.filter((t) => t.booking && !isWatched(t)).sort((a, b) => a.booking!.depart.localeCompare(b.booking!.depart));
  for (const t of booked) {
    const b = t.booking!;
    const r = countLeave(b.depart, b.ret, leaveOptions({ ...s, specialUsed: used }, b.outTime));
    for (const u of r.special) used[u.key] = (used[u.key] ?? 0) + u.days;
    leave.set(t.id, r);
  }
  return { leave, used };
}

/** The settings to rank with: special leave that booked trips have used is no longer there for the others. */
export function afterBookings(s: Settings, trips: Trip[]): Settings {
  return s.extraDaysOff.some((e) => e.kind === "special") ? { ...s, specialUsed: bookedLeave(trips, s).used } : s;
}

/** Trips that are over, for the passport: latest first. */
export function pastTrips(trips: Trip[], s: Settings, today: ISODate): PastTrip[] {
  const counted = bookedLeave(trips, s).leave;
  return trips
    .filter((t) => t.booking && isPast(t, today))
    .sort((a, b) => b.booking!.depart.localeCompare(a.booking!.depart))
    .map((t) => {
      const b = t.booking!;
      const leave = counted.get(t.id)!;
      const d = toDate(b.depart);
      return {
        id: t.id, name: t.name, hue: tripHue(t), activity: t.activity, year: d.getUTCFullYear(), month: monthShort(d.getUTCMonth()),
        spent: b.paid, daysOff: leave.daysOff, leave: leave.leaveDays,
      };
    });
}
