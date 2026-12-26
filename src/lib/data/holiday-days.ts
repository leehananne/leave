import { SG_HOLIDAYS, type ISODate, type PublicHoliday } from "@/lib/domain";

/** The drawings in components/leave/holiday-art.tsx. */
export type HolidayArtName =
  | "fireworks" | "oranges" | "firecrackers" | "ang-bao" | "ketupat" | "bun" | "biceps" | "mosque" | "lotus" | "parachute" | "lamp" | "tree" | "bunting";

/** One drawing per holiday, or one per day for a holiday that lasts several (D-036). */
const ART: Record<string, HolidayArtName[]> = {
  "New Year's Day": ["fireworks"],
  "Chinese New Year": ["oranges", "firecrackers", "ang-bao"],
  "Hari Raya Puasa": ["ketupat"],
  "Good Friday": ["bun"],
  "Labour Day": ["biceps"],
  "Hari Raya Haji": ["mosque"],
  "Vesak Day": ["lotus"],
  "National Day": ["parachute"],
  "Deepavali": ["lamp"],
  "Christmas Day": ["tree"],
};

export interface HolidayDay {
  /** "Chinese New Year", without "(day 2)". */
  name: string;
  art: HolidayArtName;
  /** "Chinese New Year, day 2", or "Vesak Day, day in lieu" for the Monday. */
  label: string;
  /** This day's place in the holiday, from 0, and how many days it has. */
  index: number;
  of: number;
  /** The weekday off for a holiday that fell on a Sunday. */
  inLieu: boolean;
}

/** Every holiday date on the calendar: the day itself, and the Monday off when it falls on a Sunday. */
export function holidayDays(holidays: PublicHoliday[] = SG_HOLIDAYS): Map<ISODate, HolidayDay> {
  const groups = new Map<string, { name: string; dates: Set<ISODate>; real: Set<ISODate> }>();
  for (const h of holidays) {
    const name = h.name.replace(/ \(day \d\)$/, "");
    const key = `${name}/${h.date.slice(0, 4)}`;
    const g = groups.get(key) ?? { name, dates: new Set(), real: new Set() };
    g.dates.add(h.date).add(h.observed);
    g.real.add(h.date);
    groups.set(key, g);
  }
  const out = new Map<ISODate, HolidayDay>();
  for (const { name, dates, real } of groups.values()) {
    const art = ART[name] ?? ["bunting"];
    const days = [...dates].sort();
    days.forEach((d, index) => {
      const inLieu = !real.has(d);
      const label = inLieu ? `${name}, day in lieu` : real.size > 1 ? `${name}, day ${index + 1}` : name;
      out.set(d, { name, label, art: art[index % art.length], index, of: days.length, inLieu });
    });
  }
  return out;
}
