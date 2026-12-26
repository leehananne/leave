import { addDays, isWeekend, weekday, type ISODate } from "./dates";
import { SG_HOLIDAYS, type PublicHoliday } from "./holidays";
import type { FreeDay, LeaveOptions } from "./leave";
import { leaveYearOf, type Credit } from "./balance";
import { specialBetween } from "./special";
import type { ExtraDayOff, Settings, SpecialLeave, UserHoliday } from "./settings";

/**
 * Employer-specific days off on top of MOM's calendar (domain-rules.md §1.2–1.4, D-006, D-013):
 * Saturday holidays, extra days off (fixed, floating or special), and holidays the person added before MOM published them.
 */

/** MOM's holidays plus the person's own. A date MOM already has is MOM's; the person's copy is ignored. */
export function holidaysFor(user: UserHoliday[], mom: PublicHoliday[] = SG_HOLIDAYS): PublicHoliday[] {
  const taken = new Set(mom.map((h) => h.observed));
  const added = user.filter((u) => !taken.has(u.date)).map((u): PublicHoliday => ({ date: u.date, name: u.name, observed: u.date, source: "user" }));
  return [...mom, ...added];
}

/** "Confirmed by MOM" once the dataset has a holiday on that date; until then "Added by you". */
export function userHolidayStatus(u: UserHoliday, mom: PublicHoliday[] = SG_HOLIDAYS): "confirmed" | "added" {
  return mom.some((h) => h.observed === u.date) ? "confirmed" : "added";
}

/** Public holidays that fall on a Saturday, the ones the Saturday policy applies to. */
export function saturdayHolidays(holidays: PublicHoliday[] = SG_HOLIDAYS): PublicHoliday[] {
  return holidays.filter((h) => weekday(h.date) === 6);
}

/** Fixed extra days that land on weekdays become free (or half-free) days in leave counting. */
export function freeDaysOf(extra: ExtraDayOff[]): FreeDay[] {
  return extra.flatMap((e) => (e.kind === "fixed" && !isWeekend(e.date) ? [{ date: e.date, portion: e.portion, name: e.name }] : []));
}

/** The special leaves among the extra days off. */
export function specialsOf(extra: ExtraDayOff[]): SpecialLeave[] {
  return extra.filter((e) => e.kind === "special");
}

/** Leave-counting options from a person's settings. Every count of leave goes through this. */
export function leaveOptions(s: Settings, departTime?: string): LeaveOptions {
  return {
    holidays: holidaysFor(s.userHolidays),
    departurePolicy: s.departurePolicy,
    returnPolicy: s.returnPolicy,
    saturdayPolicy: s.saturdayPolicy,
    inLieuDates: s.saturdayPolicy === "company" ? Object.values(s.inLieu).filter(Boolean) : [],
    freeDays: freeDaysOf(s.extraDaysOff),
    special: specialsOf(s.extraDaysOff),
    specialUsed: s.specialUsed,
    departTime,
  };
}

/**
 * Days that add to the balance instead of freeing a date: floating extra days (a day in lieu) and, with the
 * `choose` policy, one day per Saturday holiday — each in the leave year it belongs to.
 */
export function leaveCredits(s: Settings): Credit[] {
  const floating = s.extraDaysOff.flatMap((e) => (e.kind === "floating" ? [{ year: e.year, days: e.days, label: e.name }] : []));
  const saturdays =
    s.saturdayPolicy === "choose"
      ? saturdayHolidays(holidaysFor(s.userHolidays)).map((h) => ({ year: leaveYearOf(h.date, s.leave.yearStartMonth), days: 1, label: `${h.name} (Saturday)`, date: h.date }))
      : [];
  return [...floating, ...saturdays];
}

/** Special leave still there to use for dates from `start` to `end`, by name. It's on top of the balance, never in it (D-025). */
export function specialLeft(s: Settings, start: ISODate, end: ISODate, today: ISODate): { name: string; days: number }[] {
  return specialBetween(specialsOf(s.extraDaysOff), start, end)
    .filter((y) => y.date >= start && y.date <= end && y.to >= today)
    .map((y) => ({ name: y.name, days: Math.max(0, y.days - (s.specialUsed?.[y.key] ?? 0)) }))
    .filter((y) => y.days > 0);
}

/**
 * Common half days Singapore employers give, for one-tap adding: Christmas Eve and Chinese New Year eve,
 * on weekdays from `today` on, skipping dates already in the list.
 */
export function suggestedExtraDays(today: ISODate, extra: ExtraDayOff[], holidays: PublicHoliday[] = SG_HOLIDAYS): { name: string; date: ISODate }[] {
  const have = new Set(extra.flatMap((e) => (e.kind === "fixed" ? [e.date] : [])));
  const years = [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1];
  const candidates = [
    ...years.map((y) => ({ name: "Christmas Eve", date: `${y}-12-24` })),
    ...holidays.filter((h) => h.name === "Chinese New Year").map((h) => ({ name: "Chinese New Year eve", date: addDays(h.date, -1) })),
  ];
  return candidates
    .filter((c) => c.date >= today && !isWeekend(c.date) && !have.has(c.date))
    .sort((a, b) => a.date.localeCompare(b.date));
}
