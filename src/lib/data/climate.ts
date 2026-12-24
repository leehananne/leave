import { addDays, eachDay, toDate, type ISODate, type Weather } from "@/lib/domain";
import table from "./climate.json";

/**
 * Average temperatures and rain by month per airport (Meteostat, CC BY 4.0, and NASA POWER where it has no station;
 * rebuild with scripts/climate.mjs). Climate, not a forecast: it says what those weeks are usually like. Used for
 * season scores (D-026) and for people who favour milder months (D-020).
 * A row is the latitude, 12 pairs of average low and high in °C, then 12 of rain in mm a day.
 */
const CLIMATE: Record<string, number[]> = table;

const TROPIC = 23.5;
const SEASONS = ["winter", "spring", "summer", "autumn"];

/** "Late spring", from the date and hemisphere; undefined in the tropics. Winter is Dec–Feb in the north. */
function seasonAt(latitude: number, date: ISODate): string | undefined {
  if (Math.abs(latitude) < TROPIC) return undefined;
  const month = toDate(date).getUTCMonth();
  const i = (month + 1 + (latitude < 0 ? 6 : 0)) % 12;
  return `${["Early", "Mid", "Late"][i % 3]} ${SEASONS[Math.floor(i / 3)]}`.replace("Mid ", "Mid-");
}

/** A monthly average on one day, sliding between the middles of the months so 31 May isn't a step from 1 June. */
export function onDay(date: ISODate, monthly: (month: number) => number): number {
  const d = toDate(date), month = d.getUTCMonth();
  const days = new Date(Date.UTC(d.getUTCFullYear(), month + 1, 0)).getUTCDate();
  const t = (d.getUTCDate() - 0.5) / days - 0.5; // −0.5 … 0.5 from the middle of the month
  const other = (month + (t < 0 ? 11 : 1)) % 12, share = Math.abs(t);
  return monthly(month) * (1 - share) + monthly(other) * share;
}

export interface ClimateDay {
  low: number;
  high: number;
  /** mm a day. */
  rain: number;
}

/** What one day is usually like at an airport. Undefined when the table doesn't have it. */
export function climateOn(airport: string, date: ISODate): ClimateDay | undefined {
  const row = CLIMATE[airport];
  return row && { low: onDay(date, (m) => row[1 + m * 2]), high: onDay(date, (m) => row[2 + m * 2]), rain: onDay(date, (m) => row[25 + m]) };
}

/** What a window is usually like, at the first of the airports the table has. Undefined when it has none of them. */
export function weatherFor(airports: string[], depart: ISODate, ret: ISODate): Weather | undefined {
  const airport = airports.find((a) => CLIMATE[a]);
  if (!airport) return undefined;
  const days = eachDay(depart, ret).map((d) => climateOn(airport, d)!);
  const mean = (k: "low" | "high") => Math.round((days.reduce((sum, d) => sum + d[k], 0) / days.length) * 10) / 10;
  const middle = addDays(depart, Math.floor((days.length - 1) / 2));
  return { low: mean("low"), high: mean("high"), season: seasonAt(CLIMATE[airport][0], middle) };
}
