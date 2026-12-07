"use client";

import { useCallback, useMemo } from "react";
import {
  balanceOn,
  countLeave,
  leaveBalances,
  leaveYearOf,
  leftBefore,
  setDaysLeftNow as daysLeftEntry,
  spendsOf,
  toISO,
  type ISODate,
  type LeaveRules,
  type LeaveYearEntry,
  type Settings,
  type Spend,
  type YearBalance,
} from "@/lib/domain";
import type { Trip } from "@/lib/data/types";
import { useSettings } from "@/lib/settings-store";
import { useTrips, type TripSummary } from "@/lib/use-trips";

/** Leave the booked trips use, one spend per leave day, counted with the person's own policies. */
export function bookedSpends(trips: Trip[], s: Settings): Spend[] {
  return trips.flatMap((t) =>
    t.status === "booked" && t.booking
      ? spendsOf(
          countLeave(t.booking.depart, t.booking.ret, {
            departurePolicy: s.departurePolicy,
            returnPolicy: s.returnPolicy,
            saturdayPolicy: s.saturdayPolicy,
            inLieuDates: s.inLieuDates,
            departTime: t.booking.outTime,
          }),
          t.name,
        )
      : [],
  );
}

/** Leave each watched trip's current best window would use. */
export function watchingSpends(trips: TripSummary[]): Spend[] {
  return trips.flatMap((t) => (t.trip.status === "watching" && t.best ? spendsOf(t.best.leave, t.trip.name) : []));
}

export interface LeavePicture {
  /** The leave year shown: the one the next watched trip falls in, else this one. */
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
  const ahead = watching.filter((s) => s.date >= today).map((s) => leaveYearOf(s.date, rules.yearStartMonth));
  const year = ahead.length ? Math.min(...ahead) : currentYear;
  const [balance] = leaveBalances([year], rules, settings.leaveYears, booked, watching);
  const planned = new Set(watching.filter((s) => leaveYearOf(s.date, rules.yearStartMonth) === year).map((s) => s.label));
  return { year, balance, currentYear, tripsPlanned: planned.size };
}

/** The leave picture plus the setters Settings and onboarding use. */
export function useLeave() {
  const { trips, now } = useTrips();
  const { settings, update } = useSettings();
  const today = toISO(now);

  const picture = useMemo(() => leavePicture(trips, settings, today), [trips, settings, today]);
  const booked = useMemo(() => bookedSpends(trips.map((t) => t.trip), settings), [trips, settings]);
  const watching = useMemo(() => watchingSpends(trips), [trips]);
  const { currentYear } = picture;

  /** This leave year and the next, for the Settings breakdown. */
  const years = useMemo(
    () => leaveBalances([currentYear, currentYear + 1], settings.leave, settings.leaveYears, booked, watching),
    [currentYear, settings.leave, settings.leaveYears, booked, watching],
  );

  const setRules = useCallback((patch: Partial<LeaveRules>) => update({ leave: { ...settings.leave, ...patch } }), [settings.leave, update]);

  const setEntry = useCallback(
    (year: number, patch: Partial<LeaveYearEntry>) => {
      const prev = settings.leaveYears[year] ?? { taken: 0, adjustment: 0 };
      update({ leaveYears: { ...settings.leaveYears, [year]: { ...prev, ...patch } } });
    },
    [settings.leaveYears, update],
  );

  /** Re-reads the HR balance for the current leave year. */
  const setDaysLeftNow = useCallback(
    (days: number) => {
      const prevLeft = leftBefore(currentYear, settings.leave, settings.leaveYears, booked);
      const entry = daysLeftEntry(currentYear, days, today, settings.leave, settings.leaveYears[currentYear], prevLeft);
      update({ leaveYears: { ...settings.leaveYears, [currentYear]: entry } });
    },
    [currentYear, settings.leave, settings.leaveYears, booked, today, update],
  );

  /** Today's balance as the HR system would show it: before booked trips from today on. */
  const daysLeftNow = useMemo(() => {
    const entry = settings.leaveYears[currentYear] ?? { taken: 0, adjustment: 0 };
    const prevLeft = leftBefore(currentYear, settings.leave, settings.leaveYears, booked);
    const from = entry.asOf ?? years[0].start;
    const usedSince = booked.filter((s) => s.date >= from && s.date < today).reduce((n, s) => n + s.days, 0);
    return balanceOn(currentYear, today, settings.leave, entry, prevLeft) - usedSince;
  }, [years, settings.leave, settings.leaveYears, currentYear, booked, today]);

  return { picture, years, today, setRules, setEntry, setDaysLeftNow, daysLeftNow, rules: settings.leave };
}
