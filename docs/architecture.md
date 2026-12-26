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
                  Ranker ◄── Season scores (climate + dates table)
                     │ rankings
                     ▼
            Dashboard (PWA, mobile + desktop)
```

The ranker also takes who's going (age groups and preferences, D-020) and a table of usual temperatures per airport; the window generator takes the MOE school calendar.

Principles:
- **LLM at the edges only** — the intake chat. Leave maths, season scores, filtering and ranking are pure code.
- **Append-only price history** — every fetch is a new snapshot; rankings are recomputed from snapshots.
- **Settings re-rank without refetching** — ranking is cheap; fetching costs money.

## 2. Stack (proposed — see `decisions.md` D-003)

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript, installable PWA | Known stack; server routes for the chat and API keys |
| Data | Supabase Postgres + Row Level Security | Known stack; single user, but RLS keeps keys and data safe |
| Scheduling | Vercel Cron → Next.js route (D-017) | One runtime with the app; Supabase pg_cron was the alternative |
| LLM | Claude API with structured output (D-018) | Intake chat, ranking explanations |
| Fare data | SerpApi Google Flights (Calendar + Flights engines); Duffel (P1 confirmation) | See §3 |
| Holidays | data.gov.sg MOM public holiday datasets | Official source |
| School calendar | MOE press releases, typed into `src/lib/domain/school.ts` once a year | Official source; no dataset |
| Climate | Meteostat monthly averages (CC BY 4.0), NASA POWER where it has no station, built into `src/lib/data/climate.json` by `scripts/climate.mjs` | No run-time calls; climate barely changes |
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
`constraints` includes the seats (adults, children, infants in a seat or on a lap). Prices are totals for the group (D-020).

Itineraries are normalised to `segments[]` with `operating_carrier` so the allowlist filter is source-independent.

## 4. Data model (Postgres)

```
settings(id, home_airport, allowlist text[], lambda, mu, rho, tau,
         saturday_ph_policy, departure_day_policy, return_day_policy,
         diversity_days, shortlist_k,
         leave_year_start_month, annual_leave, carry_cap null, carry_expiry null, leave_reserve,
         updates_seen_at null)

leave_years(owner, year, entitlement null, carried_in null, taken, taken_as_of null, adjustment)

extra_days_off(id, owner, name, kind /*fixed|floating|special*/, date null, portion null, year null, days null,
               rule null /*day|month|week|fortnight|monthEither|dates*/, use_from null, use_to null, yearly null)

user_holidays(owner, date, name)

people(id, owner, is_me, name null, age_group /*baby|child|teen|adult|senior*/,
       on_lap, mild_months, easy_journeys, school_holidays, picture jsonb)

trips(id, name, origin, destinations text[], length_days int[],
      earliest date, latest date, activity text, also_for text[] /*other goals, D-030*/, intent_text,
      cabin, max_stops, max_leave, status /*watching|paused|booked|past*/, booking jsonb null, created_at,
      people uuid[], mild_months,
      adults, children, infants_seat, infants_lap, school_holidays /*set by a trigger from people*/,
      airline_ideas jsonb null, widened_stops null /*set by the fare job, D-021*/)

holidays(date, name, observed_date, year, source_url, fetched_at)

windows(id, trip_id, depart, return, days_off, leave_days numeric,
        holidays_covered text[])

fare_snapshots(id, window_id, source, stage /*screen|detail|confirm*/,
               fetched_at, price_native, currency, price_sgd, fx_rate,
               marketing_carriers text[], operating_carriers text[],
               stops, duration_min, price_level, depart_time,
               deep_link, raw jsonb)

-- unused since D-026: season scores come from code
season_scores(destination, month, activity, score numeric,
              rationale, crowd_flag bool, source /*llm|manual*/, updated_at)

rankings(id, trip_id, computed_at, window_id, rank, cost,
         components jsonb, archetypes text[], dominated bool)

-- unused since D-018: chats aren't stored
chat_messages(id, trip_id null, role, content, tool_calls jsonb, created_at)

-- counts only, per person per day in Singapore (D-031)
usage_days(owner, day, opens, last_seen_at, chat_messages, chat_failed,
           claude_usd, fare_checks, searches)
```

**Who's going (0007).** The app writes only `trips.people` and `trips.mild_months`. A trigger works out the seats and `school_holidays` from the people's rows, drops ids that aren't the owner's, and leaves booked and past trips alone. Changing a person's age group, lap or school setting updates the watched and paused trips they're on. A trip whose seats or school setting change loses its fares and is searched again; milder months and easier journeys only re-rank.

**Hard-to-reach trips (0008).** `airline_ideas` lists the airlines that would reach a trip none of the person's do; `widened_stops` is set when the prices have more stops than the trip allows. Both are cleared with the fares. `trip_fares.segments` carries each journey's flights, for the 2-stop view.

**Bookings and Updates (0009).** `trips.booking` holds `{ depart, ret, destinationCode, carrier?, outTime?, backTime?, paid? }`; a booked trip must have one. `paid` is for everyone going. The view `fare_history` gives every finished check's prices, where `trip_fares` gives only the latest. The browser reads 45 days of it and works out the Updates page (`src/lib/updates.ts`). `settings.updates_seen_at` is when the person last opened it, for the unread marks.

**Chat contract.** `POST /api/chat` returns `{ reply, quickReplies, trip, countries }`. The page runs the same `checkTrip` as the server on that trip and after every edit to the card. Claude receives the saved people's ids, names and age groups, but not their preferences.

## 5. Jobs

| Job | Cadence | Does |
|---|---|---|
| `refresh_holidays` | Monthly + on demand | Pull MOM datasets for current and next year |
| Fare refresh (`/api/trips/{id}/refresh`, `/api/cron/refresh`; D-017) | On save or search change; then weekly, every 3 days within 6 weeks of `earliest` (Vercel Cron, daily check) | Screen (calendar, one length) → price the top 3 → if nothing fits, try 2 stops, then any airline (D-021) → save snapshots and rankings, one `fare_refreshes` row per run |
| Check price (`/api/trips/{id}/check`; D-035) | A tap on a calendar estimate | One Flights search for one of the trip's own date pairs → one `detail` snapshot on the latest run. No `fare_refreshes` row |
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
- Invite-only sign-in by email (Supabase): a code in the email, and a button that fills it in (D-028, D-032); session in cookies refreshed by `src/proxy.ts` (D-014); RLS on all tables.
- Log every external call with cost tags to monitor quota.
- Raw source payloads kept in `raw jsonb` for 30 days for debugging, then pruned.

## 8. Alternative considered — Claude-native build
A Dashboard artifact with a scheduled Claude task fetching prices via web search or a travel connector. Lowest build cost, but fare data is less reliable, the operating-carrier filter can't be enforced strictly, and there's no durable price history. Kept as a prototyping option only.
