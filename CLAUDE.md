# Leave: brief for Claude

Leave ranks holiday date windows for a Singapore-based traveller by fare, leave days spent and season.
It shows the top 3 windows per trip, using an airline allowlist and the Singapore public-holiday calendar.
Personal app, invite-only, deployed on Vercel. The owner is a UX architect and engineer: explain at graduate engineering level, concise, no padding.

## Source of truth
- `docs/` wins over code until the docs are updated: requirements.md, domain-rules.md, ranking-algorithm.md, architecture.md, decisions.md (D-001…D-036), design-brief.md, spike-serpapi.md.
- `design-system/` is the Leave design system (D-010): tokens.json, README.md, doodles.
- A change in direction gets a new D-0xx entry in docs/decisions.md (date · status · decision, then Why / Alt).

## Stack
- Next.js 16 App Router, React 19, TypeScript, vitest. `src/proxy.ts` is Next 16's replacement for middleware: it refreshes the Supabase session and gates pages, not /api/*.
- Supabase: Postgres with row-level security, sign-in by emailed code via @supabase/ssr (D-028).
- SerpApi for fares: Google Flights Calendar to screen dates, then Flights to price the shortlist.
- Vercel (Hobby): one daily cron in vercel.json.
- Node 20.12 or newer.

## Commands
- `npm run dev`: localhost:3000
- `npm test`: vitest; all tests must pass
- `npm run lint`: tsc --noEmit
- `npm run build`
- `npm run db:status`, `npm run db:check`, `npm run db:push`: Supabase migrations; needs SUPABASE_DB_URL and SUPABASE_DB_PASSWORD in .env.local
- `node scripts/sql-editor.mjs 0007`: bundles migrations 0007 onwards into supabase/sql-editor/ for pasting into Supabase's SQL Editor

## Environment
- `.env.local` is git-ignored; `.env.example` lists every variable, and the README has the full table.
- No NEXT_PUBLIC_SUPABASE_* variables means sample mode: fixture data, no sign-in. Good for UI work.
- Fare checks need SUPABASE_SECRET_KEY and SERPAPI_KEY. The cron needs CRON_SECRET.
- SERPAPI_BASE_URL is for end-to-end tests only. Never set it on Vercel.
- Never print, log or commit secret values.

## Layout
- `src/app`: routes. Screens: welcome, settings, trips/new (tiles form, plus chat), trips/[id] (detail, calendar, finding), updates. API: api/trips/[id]/refresh, api/trips/[id]/check (one price, one search) and api/cron/refresh.
- `src/components/leave`: app components. `components/ui` and `components/shell`: primitives and the app frame.
- `src/lib/domain`: pure, tested rules: leave counting, holidays, balance, days off, allowlist, windows, ranking.
- `src/lib/data`: place catalogue, season scores (season.ts; dates and sources in season-dates.ts), climate table, trip drafting, sample fixtures.
- `src/lib/fares`: SerpApi adapter (serpapi.ts), the pure refresh pipeline (refresh.ts), DB side (refresh-db.ts), recorded SerpApi responses in fixtures/.
- `src/lib/supabase`: browser, server and admin clients; table mappers (trips-db.ts, settings-db.ts).
- `src/lib/trips-store.tsx` is the client trip state; `src/lib/fare-run.ts` polls a fare run's progress.
- `supabase/migrations`: 0001–0012, all applied in production.

## Rules
- Ranking is deterministic code (D-001, D-002). An LLM may only do intake and explanations, never prices, season scores or rankings (D-026).
- The allowlist applies to the operating carrier of every segment, not the marketing carrier (D-004, D-008).
- Weekday departures at or after 19:00 cost no leave (D-009). Saturday-holiday handling is a per-person setting (D-006).
- Fare job (D-017, D-021):
  - Screen one trip length per airport, or per city where it has a Google ID (calendar search, at most 92 days per search), then price the top 3 (at most 5 Flights searches).
  - If nothing fits, try up to 2 stops, then look for airlines that do fly there (at most 6 Flights searches in all).
  - Every run is a fare_refreshes row; trips.last_refresh_id points to the latest run, and the trip_fares view serves its fares.
  - Each run checks the SerpApi allowance first; the cron keeps 15 searches in reserve for newly saved trips.
- SerpApi searches cost real quota (250 a month). Tests use the recorded fixtures. Make live calls only when asked, and say how many searches they will use.
- Task screens are exactly one screen tall: no page scroll, class `lv-fit` (D-015).
- Database:
  - Migrations only get added (next number). Never edit an applied one.
  - Every table has RLS with `owner = auth.uid()`; the browser uses only the publishable key.
  - The secret key is used only in server routes, via supabaseAdmin().
  - Each new migration ships with its SQL Editor bundle.
- UI copy: plain, short, sentence case.
- Never skip or weaken a test to get green. Fix the cause, or ask.

## Git
- `main` deploys to production. Work on a branch; every pushed branch gets a Vercel preview.
- Commit messages: imperative summary line, then a body explaining why.
- Migrations must be applied to Supabase before the code that needs them merges.