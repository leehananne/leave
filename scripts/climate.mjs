#!/usr/bin/env node
/**
 * Rebuilds src/lib/data/climate.json: the average daily low, high and rain for each month, per airport. Used for
 * season scores (D-026), and to tell mild months from hot or freezing ones for people who'd rather avoid them (D-020).
 *
 *   node scripts/climate.mjs
 *
 * Airports: OurAirports (public domain), the large ones with scheduled flights plus every airport in places.ts.
 * Weather: Meteostat (CC BY 4.0, https://dev.meteostat.net/license), from the nearest station that has, in order:
 * climate normals (1991–2020, else 1981–2010), monthly records since 2001 (at least 3 years for temperature and 5 for
 * rain, which varies more), normals for 1961–1990. Temperature and rain can come from different stations.
 * Gaps: NASA POWER (public domain, https://power.larc.nasa.gov), 2016–2025. It's worked out from satellites over a cell
 * about 50 km wide, so it's only used where no station has figures: it gives Manila 12.7 mm a day in December, where
 * the station has 2.3.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const AIRPORTS = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const STATIONS = "https://bulk.meteostat.net/v2/stations/lite.json.gz";
const POWER = (a) => `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MIN,T2M_MAX,PRECTOTCORR&community=AG&longitude=${a.lon}&latitude=${a.lat}&start=20160101&end=20251231&format=JSON`;
const BULK = (kind, id) => `https://bulk.meteostat.net/v2/${kind}/${id}.csv.gz`;
const OUT = fileURLToPath(new URL("../src/lib/data/climate.json", import.meta.url));
const PLACES = readFileSync(new URL("../src/lib/data/places.ts", import.meta.url), "utf8");

/** A station further than this, or this much higher or lower, has different weather. */
const MAX_KM = 60, MAX_M = 250;
/** Stations tried per airport, nearest first. */
const TRIES = 8;
/** How much colder it gets with height, in °C per metre: a NASA cell's average height can be far from the airport's. */
const LAPSE = 6.5 / 1000;
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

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
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const tenth = (x) => Math.round(x * 10) / 10;
const num = (x) => (x === "" || x == null ? NaN : Number(x));

/** Each month's average of `value(row)`, or null when a month has fewer than `least` rows with one. */
const byMonth = (rows, value, least = 1) => {
  const months = Array.from({ length: 12 }, (_, i) => rows.filter((r) => r.month === i + 1).map(value).filter(Number.isFinite));
  return months.every((m) => m.length >= least) ? months.map(mean) : null;
};
/** Twelve [low, high] pairs. */
const temperatures = (rows, least) => {
  const whole = rows.filter((r) => Number.isFinite(r.low) && Number.isFinite(r.high));
  const low = byMonth(whole, (r) => r.low, least), high = byMonth(whole, (r) => r.high, least);
  return low && high && low.map((l, i) => [Math.round(l), Math.round(high[i])]);
};
/** Twelve averages in mm a day, from monthly totals. */
const rainfall = (rows, least) => byMonth(rows, (r) => r.rain, least)?.map((mm, i) => tenth(mm / DAYS[i])) ?? null;

/** Columns: start, end, month, tmin, tmax, prcp, … */
const normals = (end) => async (s) =>
  s.inventory.normals?.end ? (await csv("normals", s.id)).filter((r) => r[1] === end).map((r) => ({ month: +r[2], low: num(r[3]), high: num(r[4]), rain: num(r[5]) })) : [];
/** Columns: year, month, tavg, tmin, tmax, prcp, … */
const records = async (s) =>
  s.inventory.monthly?.end ? (await csv("monthly", s.id)).filter((r) => +r[0] >= 2001).map((r) => ({ month: +r[1], low: num(r[3]), high: num(r[4]), rain: num(r[5]) })) : [];
const SOURCES = [normals("2020"), normals("2010"), records, normals("1990")];

const fromStations = async (near, read, years) => {
  for (const source of SOURCES) for (const s of near) {
    const found = read(await source(s), source === records ? years : 1);
    if (found) return found;
  }
  return null;
};

/** NASA's daily figures, averaged by month. Below −900 means none for that day. */
const fromNasa = async (a) => {
  let res;
  for (let wait = 5; ; wait *= 2) {
    res = await fetch(POWER(a));
    if (res.ok || wait > 80) break;
    await new Promise((done) => setTimeout(done, wait * 1000));
  }
  if (!res.ok) throw new Error(`NASA, ${a.code}: ${res.status}`);
  const { geometry, properties: { parameter: p } } = await res.json();
  const warmer = (geometry.coordinates[2] - a.m) * LAPSE;
  const value = (x) => (x > -900 ? x : NaN);
  const rows = Object.keys(p.T2M_MAX).map((d) => ({ month: +d.slice(4, 6), low: value(p.T2M_MIN[d]) + warmer, high: value(p.T2M_MAX[d]) + warmer, rain: value(p.PRECTOTCORR[d]) }));
  return { temps: temperatures(rows), rain: byMonth(rows, (r) => r.rain).map(tenth) };
};

const inParallel = async (n, items, work) => {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => {
    for (let a; (a = queue.shift()); ) await work(a);
  }));
};

const found = {};
await inParallel(12, airports, async (a) => {
  const near = stations.map((s) => ({ ...s, d: km(a, s) })).filter((s) => s.d <= MAX_KM && Math.abs(s.m - a.m) <= MAX_M).sort((x, y) => x.d - y.d).slice(0, TRIES);
  found[a.code] = { temps: await fromStations(near, temperatures, 3), rain: await fromStations(near, rainfall, 5) };
});
const gaps = airports.filter((a) => !found[a.code].temps || !found[a.code].rain);
await inParallel(4, gaps, async (a) => {
  const nasa = await fromNasa(a), f = found[a.code];
  f.nasa = [f.temps ? "" : "temperature", f.rain ? "" : "rain"].filter(Boolean).join(" and ");
  f.temps ??= nasa.temps;
  f.rain ??= nasa.rain;
});

// [latitude, then low and high for each month, then rain for each month].
const out = Object.fromEntries(airports.map((a) => [a.code, [Math.round(a.lat), ...found[a.code].temps.flat(), ...found[a.code].rain]]));
const sorted = Object.keys(out).sort().map((c) => `  "${c}": [${out[c].join(", ")}]`);
writeFileSync(OUT, `{\n${sorted.join(",\n")}\n}\n`);
console.log(`${sorted.length} airports → ${OUT}`);
for (const what of ["rain", "temperature", "temperature and rain"]) {
  const codes = airports.map((a) => a.code).filter((c) => found[c].nasa === what).sort();
  console.log(`From NASA, ${what} (${codes.length}): ${codes.join(" ")}`);
}
