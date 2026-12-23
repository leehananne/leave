import { describe, expect, it } from "vitest";
import { countLeave, DEFAULT_SETTINGS, leaveOptions, rank } from "@/lib/domain";
import { afterBookings, bookedLeave, bookingFrom, bookingProblem, isBooked, isPast, isWatched, pastTrips, plannedTrips } from "./bookings";
import { leavePicture } from "@/lib/use-leave";
import { buildTrips } from "./fixtures";

const NOW = new Date("2026-12-16T04:00:00Z");
const trips = buildTrips(NOW);
const trip = (id: string) => trips.find((t) => t.id === id)!;

describe("booked and past trips", () => {
  const hk = trip("hong-kong"); // 25–28 Dec

  it("stays booked until the day after the return", () => {
    expect(isBooked(hk, "2026-12-28")).toBe(true);
    expect(isPast(hk, "2026-12-28")).toBe(false);
    expect(isBooked(hk, "2026-12-29")).toBe(false);
    expect(isPast(hk, "2026-12-29")).toBe(true);
  });

  it("never makes a watched trip past", () => {
    expect(isPast(trip("japan"), "2030-01-01")).toBe(false);
    expect(isWatched(trip("japan"))).toBe(true);
    expect(isWatched({ status: "paused" })).toBe(true);
    expect(isWatched(hk)).toBe(false);
  });

  it("puts paused trips after the ones being watched", () => {
    const list = trips.map((t) => ({ trip: t.id === "japan" ? { ...t, status: "paused" as const } : t }));
    expect(plannedTrips(list).map((t) => t.trip.id)).toEqual(["korea", "taiwan", "iceland", "japan"]);
  });

  it("counts a past trip's leave the way the balance does", () => {
    const [p, ...rest] = pastTrips(trips, DEFAULT_SETTINGS, "2027-01-05");
    const leave = countLeave("2026-12-25", "2026-12-28", leaveOptions(DEFAULT_SETTINGS, "08:05"));
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ id: "hong-kong", year: 2026, month: "Dec", spent: 468, daysOff: 4, leave: leave.leaveDays });
    expect(pastTrips(trips, DEFAULT_SETTINGS, "2026-12-20")).toEqual([]);
  });

  it("files past trips by the year they left, latest first", () => {
    const over = [{ ...hk, id: "a", booking: { ...hk.booking!, depart: "2025-12-30", ret: "2026-01-02" } }, hk];
    expect(pastTrips(over, DEFAULT_SETTINGS, "2027-01-05").map((p) => [p.id, p.year])).toEqual([["hong-kong", 2026], ["a", 2025]]);
  });
});

describe("the leave card", () => {
  const booked = { ...trip("japan"), status: "booked" as const, booking: { depart: "2027-11-19", ret: "2027-11-25", destinationCode: "HND", outTime: "19:40" } };

  it("shows a booked trip's year when nothing is being watched, with its leave taken off", () => {
    const p = leavePicture([{ trip: booked } as never], DEFAULT_SETTINGS, "2026-12-16");
    expect(p).toMatchObject({ year: 2027, currentYear: 2026, tripsPlanned: 0 });
    expect(p.balance.left).toBe(DEFAULT_SETTINGS.leave.entitlement - 4);
  });

  it("leaves a paused trip out of what's planned", () => {
    const japan = trip("japan"), best = rank(japan.priced, DEFAULT_SETTINGS).top[0];
    const planned = (status: "watching" | "paused") => leavePicture([{ trip: { ...japan, status }, best } as never], DEFAULT_SETTINGS, "2026-12-16").tripsPlanned;
    expect([planned("watching"), planned("paused")]).toEqual([1, 0]);
  });
});

describe("special leave and booked trips", () => {
  const birthday = { id: "b", name: "Birthday leave", kind: "special" as const, date: "2027-03-14", days: 1, rule: "fortnight" as const, yearly: true };
  const s = { ...DEFAULT_SETTINGS, extraDaysOff: [birthday] };
  const book = (id: string, depart: string, ret: string) => ({ ...trip("hong-kong"), id, booking: { depart, ret, destinationCode: "HKG" } });
  const later = book("later", "2027-03-22", "2027-03-23"), first = book("first", "2027-03-15", "2027-03-16");

  it("goes to the first trip to leave, and no other", () => {
    const { leave, used } = bookedLeave([later, first], s);
    expect([leave.get("first")!.leaveDays, leave.get("later")!.leaveDays]).toEqual([1, 2]);
    expect(used).toEqual({ "b@2027": 1 });
    expect(leavePicture([{ trip: later }, { trip: first }] as never, s, "2026-12-16").balance.left).toBe(18 - 3);
  });

  it("is there for every trip being planned until one is booked", () => {
    const planned = { ...first, status: "watching" as const };
    expect(afterBookings(s, [planned]).specialUsed).toEqual({});
    expect(afterBookings(s, [planned, later]).specialUsed).toEqual({ "b@2027": 1 });
    expect(afterBookings(DEFAULT_SETTINGS, [later])).toBe(DEFAULT_SETTINGS);
  });
});

describe("a booking from a window", () => {
  const japan = trip("japan");
  const [w] = rank(japan.priced, DEFAULT_SETTINGS).top;

  it("fills in the dates, flight and price", () => {
    expect(bookingFrom(japan, w)).toMatchObject({ depart: w.depart, ret: w.ret, carrier: w.carrier, outTime: w.departTime });
    expect(bookingFrom(japan, w).paid).toBeGreaterThan(0);
  });

  it("uses the airport the flight lands at, when it's one of the trip's", () => {
    const seg = { from: "SIN", marketing: "SQ", flight: "SQ 1", depart: "", arrive: "", minutes: 1 };
    const landing = (to: string) => bookingFrom(japan, { ...w, segments: [{ ...seg, to }] as unknown as typeof w.segments }).destinationCode;
    expect(landing("KIX")).toBe("KIX");
    expect(landing("OKA")).toBe("HND");
  });

  it("catches dates that can't be right", () => {
    expect(bookingProblem({ depart: "", ret: "2027-01-01" })).toBe("Add both dates.");
    expect(bookingProblem({ depart: "2027-01-05", ret: "2027-01-01" })).toBe("The return is before the departure.");
    expect(bookingProblem({ depart: "2027-01-05", ret: "2028-01-05" })).toBe("That's 366 days. Check the dates.");
    expect(bookingProblem({ depart: "2027-01-05", ret: "2027-01-05" })).toBeNull();
  });
});
