#!/usr/bin/env node
/**
 * Rebuilds src/lib/data/airports.json: IATA codes of airports with scheduled flights, by country.
 * The chat intake checks Claude's airport codes against it (D-018). Source: OurAirports, public domain.
 *
 *   node scripts/airports.mjs
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SOURCE = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const OUT = fileURLToPath(new URL("../src/lib/data/airports.json", import.meta.url));

/** One CSV line, with quoted fields ("" is an escaped quote). */
const fields = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replaceAll('""', '"'));

const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`${SOURCE}: ${res.status}`);
const [head, ...lines] = (await res.text()).trim().split(/\r?\n/);
const col = Object.fromEntries(fields(head).map((name, i) => [name, i]));

const byCountry = {};
for (const line of lines) {
  const f = fields(line);
  const code = f[col.iata_code], country = f[col.iso_country];
  if (f[col.scheduled_service] !== "yes" || !/^[A-Z]{3}$/.test(code) || !/_airport$/.test(f[col.type])) continue;
  (byCountry[country] ??= new Set()).add(code);
}

const sorted = Object.keys(byCountry).sort().map((c) => `  "${c}": "${[...byCountry[c]].sort().join(" ")}"`);
writeFileSync(OUT, `{\n${sorted.join(",\n")}\n}\n`);
console.log(`${Object.values(byCountry).reduce((n, s) => n + s.size, 0)} airports in ${sorted.length} countries → ${OUT}`);
