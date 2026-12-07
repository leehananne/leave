import type { ISODate } from "./dates";

/**
 * Singapore gazetted public holidays (MOM, published on data.gov.sg).
 * `observed` is the date that is actually a day off: MOM moves Sunday holidays to Monday.
 * Saturday holidays move nowhere automatically; the employer gives a day off or pay (`saturdayPolicy`, D-006).
 *
 * Seed data only. The `refresh_holidays` job replaces this from the live dataset;
 * re-verify against data.gov.sg before relying on it (domain-rules.md §1).
 */
export interface PublicHoliday {
  date: ISODate;
  name: string;
  observed: ISODate;
  /** `user`: added by the person before MOM's dataset has it. Unset = MOM. */
  source?: "mom" | "user";
}

export const SG_HOLIDAYS: PublicHoliday[] = [
  // 2026
  { date: "2026-01-01", name: "New Year's Day", observed: "2026-01-01" },
  { date: "2026-02-17", name: "Chinese New Year", observed: "2026-02-17" },
  { date: "2026-02-18", name: "Chinese New Year (day 2)", observed: "2026-02-18" },
  { date: "2026-03-21", name: "Hari Raya Puasa", observed: "2026-03-21" },
  { date: "2026-04-03", name: "Good Friday", observed: "2026-04-03" },
  { date: "2026-05-01", name: "Labour Day", observed: "2026-05-01" },
  { date: "2026-05-27", name: "Hari Raya Haji", observed: "2026-05-27" },
  { date: "2026-05-31", name: "Vesak Day", observed: "2026-06-01" },
  { date: "2026-08-09", name: "National Day", observed: "2026-08-10" },
  { date: "2026-11-08", name: "Deepavali", observed: "2026-11-09" },
  { date: "2026-12-25", name: "Christmas Day", observed: "2026-12-25" },
  // 2027 (MOM, 18 Jun 2026)
  { date: "2027-01-01", name: "New Year's Day", observed: "2027-01-01" },
  { date: "2027-02-06", name: "Chinese New Year", observed: "2027-02-06" },
  { date: "2027-02-07", name: "Chinese New Year (day 2)", observed: "2027-02-08" },
  { date: "2027-03-10", name: "Hari Raya Puasa", observed: "2027-03-10" },
  { date: "2027-03-26", name: "Good Friday", observed: "2027-03-26" },
  { date: "2027-05-01", name: "Labour Day", observed: "2027-05-01" },
  { date: "2027-05-17", name: "Hari Raya Haji", observed: "2027-05-17" },
  { date: "2027-05-20", name: "Vesak Day", observed: "2027-05-20" },
  { date: "2027-08-09", name: "National Day", observed: "2027-08-09" },
  { date: "2027-10-28", name: "Deepavali", observed: "2027-10-28" },
  { date: "2027-12-25", name: "Christmas Day", observed: "2027-12-25" },
];

/** Map of observed day-off date → holiday name. */
export function observedHolidayMap(holidays: PublicHoliday[] = SG_HOLIDAYS): Map<ISODate, string> {
  return new Map(holidays.map((h) => [h.observed, h.name]));
}

/** Years MOM has published holidays for. Holidays the person added don't count: they're not the full list. */
export function publishedYears(holidays: PublicHoliday[] = SG_HOLIDAYS): Set<number> {
  return new Set(holidays.filter((h) => h.source !== "user").map((h) => Number(h.date.slice(0, 4))));
}
