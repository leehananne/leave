#!/usr/bin/env node
/**
 * Rebuilds src/lib/data/climate.json: the average daily low and high for each month, per airport. Used to tell mild
 * months from hot or freezing ones for people who'd rather avoid them (D-020).
 *
 *   node scripts/climate.mjs
 *
 * Airports: OurAirports (public domain), the large ones with scheduled flights plus every airport in places.ts.
 * Temperatures: Meteostat (CC BY 4.0, https://dev.meteostat.net/license), from the nearest station that has, in order:
 * climate normals (1991–2020, else 1981–2010), at least 3 years of monthly records since 2001, normals for 1961–1990.
 * An airport with no station nearby is left out, and its trips aren't weighed by weather.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const AIRPORTS = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const STATIONS = "https://bulk.meteostat.net/v2/stations/lite.json.gz";
const BULK = (kind, id) => `https://bulk.meteostat.net/v2/${kind}/${id}.csv.gz`;
const OUT = fileURLToPath(new URL("../src/lib/data/climate.json", import.meta.url));
const PLACES = readFileSync(new URL("../src/lib/data/places.ts", import.meta.url), "utf8");

/** A station further than this, or this much higher or lower, has different weather. */
const MAX_KM = 60, MAX_M = 250;
/** Stations tried per airport, nearest first. */
const TRIES = 8;

const get = async (url) => {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};
/** One CSV line, with quoted fields ("" is an escaped quote). */
const fields = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replaceAll('""', '"'));
const rad = (d) => (d * Math.PI) / 180;
const km = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2));

const [head, ...lines] = (await get(AIRPORTS)).toString().trim().split(/\r?\n/);
const col = Object.fromEntries(fields(head).map((name, i) => [name, i]));
const inPlaces = new Set([...PLACES.matchAll(/codes: \[([^\]]+)\]/g)].flatMap((m) => m[1].match(/[A-Z]{3}/g)));
const airports = lines.map(fields)
  .filter((f) => /^[A-Z]{3}$/.test(f[col.iata_code]) && f[col.scheduled_service] === "yes" && (f[col.type] === "large_airport" || inPlaces.has(f[col.iata_code])))
  .map((f) => ({ code: f[col.iata_code], lat: +f[col.latitude_deg], lon: +f[col.longitude_deg], m: (+f[col.elevation_ft] || 0) * 0.3048 }));

const stations = JSON.parse(gunzipSync(await get(STATIONS)))
  .map((s) => ({ id: s.id, inventory: s.inventory, lat: s.location.latitude, lon: s.location.longitude, m: s.location.elevation ?? 0 }));

const cache = new Map();
const csv = (kind, id) => {
  const key = `${kind}/${id}`;
  if (!cache.has(key)) cache.set(key, get(BULK(kind, id)).then((gz) => (gz ? gunzipSync(gz).toString().trim().split(/\r?\n/).map((l) => l.split(",")) : [])));
  return cache.get(key);
};
const mean = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
/** Twelve [low, high] pairs from rows of { month, low, high }, or null when a month has fewer than `least`. */
const byMonth = (rows, least = 1) => {
  const months = Array.from({ length: 12 }, (_, i) => rows.filter((r) => r.month === i + 1 && Number.isFinite(r.low) && Number.isFinite(r.high)));
  return months.every((m) => m.length >= least) ? months.map((m) => [mean(m.map((r) => r.low)), mean(m.map((r) => r.high))]) : null;
};
const num = (x) => (x === "" || x == null ? NaN : Number(x));
/** Columns: start, end, month, tmin, tmax, … */
const normals = (end) => async (s) =>
  s.inventory.normals?.end ? byMonth((await csv("normals", s.id)).filter((r) => r[1] === end).map((r) => ({ month: +r[2], low: num(r[3]), high: num(r[4]) }))) : null;
/** Columns: year, month, tavg, tmin, tmax, … */
const records = async (s) =>
  s.inventory.monthly?.end ? byMonth((await csv("monthly", s.id)).filter((r) => +r[0] >= 2001).map((r) => ({ month: +r[1], low: num(r[3]), high: num(r[4]) })), 3) : null;
const SOURCES = [normals("2020"), normals("2010"), records, normals("1990")];

const out = {}, missing = [];
const queue = [...airports];
await Promise.all(Array.from({ length: 12 }, async () => {
  for (let a; (a = queue.shift()); ) {
    const near = stations.map((s) => ({ ...s, d: km(a, s) })).filter((s) => s.d <= MAX_KM && Math.abs(s.m - a.m) <= MAX_M).sort((x, y) => x.d - y.d).slice(0, TRIES);
    let found = null;
    search: for (const from of SOURCES) for (const s of near) if ((found = await from(s))) break search;
    // [latitude, then low and high for each month].
    if (found) out[a.code] = [Math.round(a.lat), ...found.flat()];
    else missing.push(a.code);
  }
}));

const sorted = Object.keys(out).sort().map((c) => `  "${c}": [${out[c].join(", ")}]`);
writeFileSync(OUT, `{\n${sorted.join(",\n")}\n}\n`);
console.log(`${sorted.length} airports → ${OUT}`);
console.log(`No station: ${missing.sort().join(" ")}`);
console.log(`Of those in places.ts: ${missing.filter((c) => inPlaces.has(c)).join(" ") || "none"}`);
