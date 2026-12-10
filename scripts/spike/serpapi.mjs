#!/usr/bin/env node
/**
 * Data spike (decisions.md → Next steps 1): what SerpApi's Google Flights engine gives us for SIN → Tokyo / Osaka.
 * Saves every raw response to src/lib/fares/fixtures/serpapi/ (test fixtures) and prints a summary.
 *
 *   node scripts/spike/serpapi.mjs account          plan and searches left (free, doesn't count)
 *   node scripts/spike/serpapi.mjs run              ~12 searches: 6 outbound, 2 returns, 2 booking options, 1 calendar
 *
 * Needs SERPAPI_KEY (sent as the api_key parameter, the only way SerpApi accepts it). In Claude's cloud
 * environment, prefix with NODE_USE_ENV_PROXY=1 so Node's fetch goes through the network proxy.
 */
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = "src/lib/fares/fixtures/serpapi";
const KEY = process.env.SERPAPI_KEY;
const BASE = { engine: "google_flights", departure_id: "SIN", currency: "SGD", hl: "en", gl: "sg", adults: "1", travel_class: "1", stops: "2" };
let used = 0;

async function call(name, params, endpoint = "search.json") {
  const qs = new URLSearchParams({ ...params, ...(KEY ? { api_key: KEY } : {}) });
  const t0 = Date.now();
  const res = await fetch(`https://serpapi.com/${endpoint}?${qs}`);
  const body = await res.json();
  const ms = Date.now() - t0;
  if (endpoint === "search.json") used++;
  mkdirSync(OUT, { recursive: true });
  // The key is never in the response, but strip search_metadata URLs that echo parameters, to be safe.
  if (body.search_metadata) for (const k of ["google_flights_url", "raw_html_file", "json_endpoint"]) delete body.search_metadata[k];
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(body, null, 2));
  console.log(`${res.status} ${name} (${ms} ms)${body.error ? ` ERROR: ${body.error}` : ""}`);
  return body;
}

const WINDOWS = [
  { id: "jan", out: "2027-01-15", ret: "2027-01-20" }, // ~5 weeks out
  { id: "cny", out: "2027-02-05", ret: "2027-02-11" }, // Chinese New Year 2027 (6–7 Feb)
  { id: "nov", out: "2027-11-19", ret: "2027-11-25" }, // foliage, ~11 months out
];
const DESTS = [
  { id: "tyo", arrival_id: "HND,NRT" },
  { id: "osa", arrival_id: "KIX" },
];

const legs = (f) => f.flights.map((s) => `${s.flight_number} ${s.airline}${s.extensions?.find((e) => /operated by/i.test(e)) ? ` [${s.extensions.find((e) => /operated by/i.test(e))}]` : ""}`).join(" → ");

if (!KEY) {
  console.error("SERPAPI_KEY is not set.");
  process.exit(1);
}
if (process.argv[2] === "account") {
  const a = await call("account", {}, "account.json");
  console.log({ plan: a.plan_name, perMonth: a.searches_per_month, left: a.plan_searches_left, total_left: a.total_searches_left, used: a.this_month_usage });
} else if (process.argv[2] === "run") {
  const outbound = {};
  for (const w of WINDOWS)
    for (const d of DESTS) {
      const r = await call(`outbound-${d.id}-${w.id}`, { ...BASE, type: "1", arrival_id: d.arrival_id, outbound_date: w.out, return_date: w.ret });
      outbound[`${d.id}-${w.id}`] = r;
      const all = [...(r.best_flights ?? []), ...(r.other_flights ?? [])];
      console.log(`  ${all.length} options; cheapest S$${Math.min(...all.map((f) => f.price ?? Infinity))}; insights: ${r.price_insights ? `${r.price_insights.lowest_price} (${r.price_insights.price_level}), history ${r.price_insights.price_history?.length ?? 0} pts` : "none"}`);
      for (const f of all.slice(0, 3)) console.log(`    S$${f.price} ${f.total_duration} min · ${legs(f)}`);
    }

  // Full round trip for two windows: return flights for the cheapest outbound, then booking options.
  for (const k of ["tyo-jan", "osa-nov"]) {
    const r = outbound[k];
    const [w] = WINDOWS.filter((x) => k.endsWith(x.id));
    const d = DESTS.find((x) => k.startsWith(x.id));
    const cheapest = [...(r.best_flights ?? []), ...(r.other_flights ?? [])].sort((a, b) => a.price - b.price)[0];
    if (!cheapest?.departure_token) { console.log(`no departure_token for ${k}`); continue; }
    const back = await call(`return-${k}`, { ...BASE, type: "1", arrival_id: d.arrival_id, outbound_date: w.out, return_date: w.ret, departure_token: cheapest.departure_token });
    const ret = [...(back.best_flights ?? []), ...(back.other_flights ?? [])][0];
    if (ret) console.log(`    return S$${ret.price} · ${legs(ret)}`);
    if (!ret?.booking_token) { console.log(`no booking_token for ${k}`); continue; }
    const book = await call(`booking-${k}`, { ...BASE, type: "1", arrival_id: d.arrival_id, outbound_date: w.out, return_date: w.ret, booking_token: ret.booking_token });
    for (const o of (book.booking_options ?? []).slice(0, 5)) {
      const t = o.together ?? o.departing ?? {};
      console.log(`    book via ${t.book_with} S$${t.price}${t.option_title ? ` (${t.option_title})` : ""}${t.booking_request ? " · has booking_request" : ""}`);
    }
  }

  // The calendar screen (google_flights_calendar): a price for every departure date at one trip length.
  await call("calendar-tyo-nov", { ...BASE, engine: "google_flights_calendar", type: "1", arrival_id: "HND,NRT", date_range_start: "2027-10-15", date_range_end: "2027-12-15", round_trip_days: "7" });
  console.log(`\nSearches used by this run: ${used}`);
} else {
  console.error("Usage: node scripts/spike/serpapi.mjs <account|run>");
  process.exit(2);
}
