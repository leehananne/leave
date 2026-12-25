"use client";

import { useCallback, useMemo } from "react";
import {
  changeRules,
  daysLeftOn,
  leaveCredits,
  leaveBalances,
  leaveYearOf,
  leftBefore,
  setDaysLeftNow as daysLeftEntry,
  spendsOf,
  toISO,
  type ISODate,
  type LeaveRules,
  type Settings,
  type Spend,
  type YearBalance,
} from "@/lib/domain";
import { bookedLeave, pastTrips } from "@/lib/data/bookings";
import { getPastTrips } from "@/lib/data/repo";
import type { PastTrip, Trip } from "@/lib/data/types";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { useTrips, type TripSummary } from "@/lib/use-trips";

/** Leave the booked trips use, one spend per leave day, counted with the person's own policies. */
export function bookedSpends(trips: Trip[], s: Settings): Spend[] {
  const { leave } = bookedLeave(trips, s);
  return trips.flatMap((t) => (t.status === "booked" && leave.has(t.id) ? spendsOf(leave.get(t.id)!, t.name) : []));
}

/** Leave each watched trip's current best window would use. */
export function watchingSpends(trips: TripSummary[]): Spend[] {
  return trips.flatMap((t) => (t.trip.status === "watching" && t.best ? spendsOf(t.best.leave, t.trip.name) : []));
}

export interface LeavePicture {
  /** The leave year shown: the one the next watched trip falls in, else the next booked trip, else this one. */
  year: number;
  balance: YearBalance;
  /** Leave year today falls in. */
  currentYear: number;
  /** Watched trips with leave days in `year`. */
  tripsPlanned: number;
}

export function leavePicture(trips: TripSummary[], settings: Settings, today: ISODate): LeavePicture {
  const rules = settings.leave;
  const currentYear = leaveYearOf(today, rules.yearStartMonth);
  const booked = bookedSpends(trips.map((t) => t.trip), settings);
  const watching = watchingSpends(trips);
  const yearsAhead = (spends: Spend[]) => spends.filter((s) => s.date >= today).map((s) => leaveYearOf(s.date, rules.yearStartMonth));
  const ahead = [yearsAhead(watching), yearsAhead(booked)].find((ys) => ys.length);
  const year = ahead ? Math.min(...ahead) : currentYear;
  const [balance] = leaveBalances([year], rules, settings.leaveYears, booked, watching, leaveCredits(settings));
  const planned = new Set(watching.filter((s) => leaveYearOf(s.date, rules.yearStartMonth) === year).map((s) => s.label));
  return { year, balance, currentYear, tripsPlanned: planned.size };
}

/** The trips that are over, latest first. */
export function usePassport(): PastTrip[] {
  const { trips, now } = useTrips();
  const { sample } = useTripStore();
  const { settings } = useSettings();
  const today = toISO(now);
  return useMemo(() => [...pastTrips(trips.map((t) => t.trip), settings, today), ...(sample ? getPastTrips() : [])], [trips, settings, today, sample]);
}

/** The leave picture plus the setters Settings and onboarding use. */
export function useLeave() {
  const { trips, now } = useTrips();
  const { settings, update } = useSettings();
  const today = toISO(now);

  const picture = useMemo(() => leavePicture(trips, settings, today), [trips, settings, today]);
  const booked = useMemo(() => bookedSpends(trips.map((t) => t.trip), settings), [trips, settings]);
  const watching = useMemo(() => watchingSpends(trips), [trips]);
  const credits = useMemo(() => leaveCredits(settings), [settings]);
  const { currentYear } = picture;

  /** This leave year and the next, for the Settings breakdown. */
  const years = useMemo(
    () => leaveBalances([currentYear, currentYear + 1], settings.leave, settings.leaveYears, booked, watching, credits),
    [currentYear, settings.leave, settings.leaveYears, booked, watching, credits],
  );

  const setRules = useCallback(
    (patch: Partial<LeaveRules>) => {
      const next = changeRules(patch, today, settings.leave, settings.leaveYears, booked, credits);
      update({ leave: next.rules, leaveYears: next.entries });
    },
    [settings.leave, settings.leaveYears, booked, credits, today, update],
  );

  /** Re-reads the HR balance for the current leave year. */
  const setDaysLeftNow = useCallback(
    (days: number) => {
      const prevLeft = leftBefore(currentYear, settings.leave, settings.leaveYears, booked, credits);
      const entry = daysLeftEntry(currentYear, days, today, settings.leave, settings.leaveYears[currentYear], prevLeft);
      update({ leaveYears: { ...settings.leaveYears, [currentYear]: entry } });
    },
    [currentYear, settings.leave, settings.leaveYears, booked, credits, today, update],
  );

  const daysLeftNow = useMemo(
    () => daysLeftOn(today, settings.leave, settings.leaveYears, booked, credits),
    [settings.leave, settings.leaveYears, booked, credits, today],
  );

  return { picture, years, booked, credits, today, setRules, setDaysLeftNow, daysLeftNow, rules: settings.leave };
}
