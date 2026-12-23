# Architecture

## 1. Pipeline

```
Chat (Claude API, structured output)
   │ trip draft, saved once confirmed
   ▼
Trip store ──► Window generator ◄── SG holidays (data.gov.sg)
                     │ windows + leave days
                     ▼
              Fare fetcher (scheduled) ◄── SerpApi (screen + detail) / Duffel (confirm, P1)
                     │ fare_snapshots
                     ▼
                  Ranker ◄── Season scores (Claude-drafted, cached)
                     │ rankings
                     ▼
            Dashboard (PWA, mobile + desktop)
```

Principles:
- **LLM at the edges only** — intake chat and season drafting. Leave maths, filtering and ranking are pure code.
- **Append-only price history** — every fetch is a new snapshot; rankings are recomputed from snapshots.
- **Settings re-rank without refetching** — ranking is cheap; fetching costs money.

## 2. Stack (proposed — see `decisions.md` D-003)

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript, installable PWA | Known stack; server routes for the chat and API keys |
| Data | Supabase Postgres + Row Level Security | Known stack; single user, but RLS keeps keys and data safe |
| Scheduling | Vercel Cron → Next.js route (D-017) | One runtime with the app; Supabase pg_cron was the alternative |
| LLM | Claude API with structured output (D-018) | Intake chat, season-table drafting, ranking explanations |
| Fare data | SerpApi Google Flights (Calendar + Flights engines); Duffel (P1 confirmation) | See §3 |
| Holidays | data.gov.sg MOM public holiday datasets | Official source |
| Hosting | Vercel | Free tier is enough for one user |

## 3. Fare data sources (state as of Nov 2026)

| Source | Role | Notes |
|---|---|---|
| **SerpApi — Google Flights Calendar** | Screening | One price per date for a route; wide coverage; scraped, so indicative |
| **SerpApi — Google Flights** | Detailed pricing | Itineraries, carriers, stops, duration and `price_insights` (lowest price, price level) |
| **Duffel** | Confirmation (P1) | Self-serve sign-up; real offers from NDC/GDS/LCC sources; one request per exact date pair, so only for the final shortlist. Check that SQ, NH and JL return content for SIN routes |
| ~~Amadeus Self-Service~~ | — | Shut down 17 Jul 2026; Enterprise only |

All sources sit behind one adapter interface:
```ts
interface FareSource {
  screen(route, dateRange, tripLength): Promise<DatePrice[]>;
  price(route, depart, return, constraints): Promise<Itinerary[]>;
}
```
Itineraries are normalised to `segments[]` with `operating_carrier` so the allowlist filter is source-independent.

## 4. Data model (Postgres)

```
settings(id, home_airport, allowlist text[], lambda, mu, rho, tau,
         saturday_ph_policy, departure_day_policy, return_day_policy,
         diversity_days, shortlist_k,
         leave_year_start_month, annual_leave, carry_cap null, carry_expiry null, leave_reserve)

leave_years(owner, year, entitlement null, carried_in null, taken, taken_as_of null, adjustment)

extra_days_off(id, owner, name, kind /*fixed|floating*/, date null, portion null, year null, days null)

user_holidays(owner, date, name)

trips(id, name, origin, destinations text[], length_days int[],
      earliest date, latest date, activity text, intent_text,
      cabin, max_stops, max_leave, status, created_at)

holidays(date, name, observed_date, year, source_url, fetched_at)

windows(id, trip_id, depart, return, days_off, leave_days numeric,
        holidays_covered text[])

fare_snapshots(id, window_id, source, stage /*screen|detail|confirm*/,
               fetched_at, price_native, currency, price_sgd, fx_rate,
               marketing_carriers text[], operating_carriers text[],
               stops, duration_min, price_level, depart_time,
               deep_link, raw jsonb)

season_scores(destination, month, activity, score numeric,
              rationale, crowd_flag bool, source /*llm|manual*/, updated_at)

rankings(id, trip_id, computed_at, window_id, rank, cost,
         components jsonb, archetypes text[], dominated bool)

chat_messages(id, trip_id null, role, content, tool_calls jsonb, created_at)
```

## 5. Jobs

| Job | Cadence | Does |
|---|---|---|
| `refresh_holidays` | Monthly + on demand | Pull MOM datasets for current and next year |
| Fare refresh (`/api/trips/{id}/refresh`, `/api/cron/refresh`; D-017) | On save or search change; then weekly, every 3 days within 6 weeks of `earliest` (Vercel Cron, daily check) | Screen (calendar, one length) → price the top 3 → save snapshots and rankings, one `fare_refreshes` row per run |
| `rank` | In the browser, on every settings change; the job also stores the top 3 it saw | Recompute rankings |
| `confirm_top3` (P1) | Daily for active trips | Duffel re-price |
| `notify` (P1) | After rank | Alert on "Good price" or rank change |

## 6. API budget

```
calls/day ≈ Σ active trips × destinations × (screen_calls + K)
```
Example: 3 active trips × 1 destination × (2 + 10) ≈ 36 calls/day ≈ 1,100/month at daily cadence. Compare against the current SerpApi plan quota; levers are K, cadence, and pausing trips. Cache identical queries within 12 h.

## 7. Security and ops
- API keys only server-side (route handlers / Edge Functions); never in the client.
- Invite-only sign-in by email (Supabase): the link in the email, or a 6-digit code once custom SMTP allows our template (D-019); session in cookies refreshed by `src/proxy.ts` (D-014); RLS on all tables.
- Log every external call with cost tags to monitor quota.
- Raw source payloads kept in `raw jsonb` for 30 days for debugging, then pruned.

## 8. Alternative considered — Claude-native build
A Dashboard artifact with a scheduled Claude task fetching prices via web search or a travel connector. Lowest build cost, but fare data is less reliable, the operating-carrier filter can't be enforced strictly, and there's no durable price history. Kept as a prototyping option only.
