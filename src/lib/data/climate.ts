import { addDays, eachDay, toDate, type ISODate, type Weather } from "@/lib/domain";
import table from "./climate.json";

/**
 * Average temperatures by month per airport (Meteostat, CC BY 4.0; rebuild with scripts/climate.mjs). Climate, not a
 * forecast: it says what those weeks are usually like. Used for people who favour milder months (D-020).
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

/** Average low and high on one day, sliding between the middles of the months so 31 May isn't a step from 1 June. */
function dayOf(row: number[], date: ISODate): [number, number] {
  const d = toDate(date), month = d.getUTCMonth();
  const days = new Date(Date.UTC(d.getUTCFullYear(), month + 1, 0)).getUTCDate();
  const t = (d.getUTCDate() - 0.5) / days - 0.5; // −0.5 … 0.5 from the middle of the month
  const other = (month + (t < 0 ? 11 : 1)) % 12, share = Math.abs(t);
  const at = (k: 0 | 1) => row[1 + month * 2 + k] * (1 - share) + row[1 + other * 2 + k] * share;
  return [at(0), at(1)];
}

/** What a window is usually like, at the first of the airports the table has. Undefined when it has none of them. */
export function weatherFor(airports: string[], depart: ISODate, ret: ISODate): Weather | undefined {
  const row = airports.map((a) => CLIMATE[a]).find(Boolean);
  if (!row) return undefined;
  const days = eachDay(depart, ret).map((d) => dayOf(row, d));
  const mean = (k: 0 | 1) => Math.round((days.reduce((sum, d) => sum + d[k], 0) / days.length) * 10) / 10;
  const middle = addDays(depart, Math.floor((days.length - 1) / 2));
  return { low: mean(0), high: mean(1), season: seasonAt(row[0], middle) };
}
