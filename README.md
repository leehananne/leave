# Leave

Leave Singapore for a holiday on the fewest leave days. For each trip, Leave ranks the three best sets of dates by fare, leave spent and season, on the airlines you pick and the Singapore public-holiday calendar.

`docs/` is the source of truth (vision, requirements, domain rules, ranking, architecture, decisions). `design-system/` is the "Leave" design system v1 (D-010). If the code disagrees with them, the docs win until they are updated.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # domain + golden ranking tests (vitest)
npm run lint     # type-check
npm run build
```

## Environment variables

Nothing here is needed to run the app on sample data. Real values go in Vercel (Project → Settings → Environment Variables) and, for local work, in `.env.local` (git-ignored; start from `.env.example`). Never paste a secret into chat or a commit.

| Variable | What it's for | Get it from | Put it in | In the browser? | Needed from |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project address | Supabase → Project Settings → Data API → Project URL | Vercel project variable, **Config** type · `.env.local` | Yes | Sign-in |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public client key; row-level security protects the data | Supabase → Project Settings → API Keys → Publishable key (`sb_publishable_…`) | Vercel project variable, **Config** type · `.env.local` | Yes | Sign-in |
| `SUPABASE_SECRET_KEY` | Server-only key the fare job writes prices with; bypasses row-level security | Supabase → Project Settings → API Keys → Secret keys (`sb_secret_…`) | Vercel project variable, **Secret** type | No | Fare checks |
| `SUPABASE_DB_URL` | Running migrations from your machine | Supabase → Connect → Session pooler URI, pasted as is (keep the `[YOUR-DATABASE-PASSWORD]` placeholder) | `.env.local` on your machine **only**, not Vercel | No | Now (`npm run db:push`) |
| `SUPABASE_DB_PASSWORD` | The database password for that URL; the script percent-encodes it, so type it as is | The password you set when creating the project (Project Settings → Database to reset it) | `.env.local` on your machine **only**, not Vercel | No | Now (`npm run db:push`) |
| `CRON_SECRET` | Proves a call to `/api/cron/refresh` came from Vercel Cron (Vercel sends it as a bearer token) | Generate it: `openssl rand -hex 32` | Vercel project variable, **Secret** type | No | Weekly refresh |
| `SERPAPI_KEY` | Fare search (calendar + flights) | serpapi.com → Dashboard → Your Private API Key | Vercel project variable, **Secret** type | No | Fare checks |
| `ANTHROPIC_API_KEY` | Add-trip chat | console.anthropic.com → API Keys | Vercel project variable, **Secret** type | No | Live chat |

- **Preview deployments** get none of these for now: they run on sample data until a separate preview Supabase project exists.
- **Names matter.** Next.js only sends variables starting with `NEXT_PUBLIC_` to the browser, and sign-in runs in the browser, so the two public Supabase values must keep that prefix.
- **`SUPABASE_SECRET_KEY` is the new-style `sb_secret_…` key.** What Supabase is retiring are the *legacy* `anon` and `service_role` keys; the publishable and secret keys replace them.
- **Claude's cloud environment** (where the data spike runs) gets the SerpApi key through its own secure credential form when that step starts, not from Vercel.
- **No Duffel:** its live API needs a registered company (decisions.md, open question 5).

## Database migrations

The SQL in `supabase/migrations/` runs in filename order with the Supabase CLI (a pinned dev dependency, so `npm install` brings it). It uses a direct database URL, so there's no `supabase login` or `link`.

1. Copy `.env.example` to `.env.local`. Fill in `SUPABASE_DB_URL` with the **Session pooler** URI exactly as Supabase shows it (the direct connection is IPv6-only on the free plan), and `SUPABASE_DB_PASSWORD` with your database password inside single quotes (`SUPABASE_DB_PASSWORD='…'`; unquoted, a `#` would cut it short). The script puts the password into the URL with any special characters encoded. Node 20.12 or newer is needed.
2. Run:

```bash
npm run db:status   # which migrations the database already has
npm run db:check    # what db:push would apply; changes nothing
npm run db:push     # apply the missing ones (asks y/n first)
```

**No terminal? Use the SQL Editor.** Open `supabase/sql-editor/0001-0004.sql` on GitHub (Raw → select all → copy), paste it into Supabase → SQL Editor → New query, and press Run. It applies the migrations in one transaction and records them the way the CLI does, so `db:push` later treats them as applied; running it twice stops with "already applied" and changes nothing. Then run `supabase/sql-editor/0005-0006.sql` (saved trips and the fare job) the same way. If 0005 is already applied, that file stops with "already applied": run `0006.sql` instead. Then `0007.sql` (travellers), `0008.sql` (airlines), `0009.sql` (booking and Updates), `0010.sql`, `0011.sql` (several goals per trip) and `0012.sql` (usage counts), in that order. `node scripts/sql-editor.mjs 0013` makes the next one.

**Run a new migration before deploying the code that needs it.** Until 0005 to 0009 are applied, loading and saving trips fails for signed-in users.

Re-running `db:push` is safe: applied migrations are recorded in `supabase_migrations.schema_migrations` and skipped. All current migrations were tested in order against Postgres 16 with a stand-in `auth` schema, including row-level security isolating two users, and through these scripts with a password containing `@ : / # ? %`.

## Sign-in setup (Supabase dashboard, once)

1. **Authentication → Sign In / Providers:** Email on; turn **off** "Allow new users to sign up". The app never creates accounts either.
2. **Authentication → Users → Add user → Create new user:** your email, tick **Auto Confirm User**. Repeat for anyone else.
3. **Authentication → URL Configuration:** Site URL = the production address (e.g. `https://leave-….vercel.app`). Redirect URLs: the production address with `/**` after it, `https://*-<team-slug>.vercel.app/**` for previews and `http://localhost:3000/**` for local work. A link asked for from an address that isn't listed opens production instead.
4. **Custom SMTP** (Authentication → Emails → SMTP Settings), before inviting anyone. Supabase's built-in sender only delivers to your own Supabase team, 2 emails an hour, on every plan.
   - With a domain: Resend or similar, once the domain is verified there.
   - Without one: a Gmail account with 2-Step Verification on. Host `smtp.gmail.com`, port `465`, username and sender = the Gmail address, password = an [app password](https://myaccount.google.com/apppasswords). Changing the Google password cancels it.
5. **Authentication → Emails → Magic Link:** subject `{{ .Token }} is your Leave code`; body = all of `supabase/templates/sign-in.html`. Its picture loads from the production address.
6. **Authentication → Sign In / Providers → Email:** code length 6, expiry 3600 seconds. The email and the app both say an hour.

The button in the email opens Leave with the code filled in (D-032). The app and the template can go live in either order: until both have, the code still works by hand.

Production needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` at build time, and migrations 0001–0012 applied **before** this code deploys. Fare checks also need `SUPABASE_SECRET_KEY` and `SERPAPI_KEY`; without them a saved trip says fare checks aren't connected. The weekly refresh needs `CRON_SECRET`.

`SERPAPI_BASE_URL` exists only for end-to-end tests (it points the adapter at a stand-in server); never set it on Vercel.

## Status

| Layer | State |
|---|---|
| Domain rules (leave counting, SG holidays, allowlist, windows) | Done, pure and unit-tested (`src/lib/domain`) |
| Employer days off (Saturday holidays, extra days, added holidays, unpublished years) | Done, tested (`days-off.ts`); in Settings and onboarding |
| Leave balance (per-person rules, carry-over, "days left now") | Done, tested (`balance.ts`); Settings, onboarding, Home and sidebar use it |
| Ranking (cost, Pareto, diversified top 3, archetypes, signal, "why") | Done, tested, runs live in the browser so settings re-rank instantly (R9) |
| Screens 1–13 from the "Leave — example screens" canvas | Built, responsive (< 640 / 640–1024 / > 1024 px), light + dark |
| Trips | Saved to Supabase (D-016): add, edit and delete from the tiles form, row-level security per person. The form searches every airport by country, city or name (`src/lib/data/place-search.ts`); the chat takes anywhere too; "best season" from climate averages and published dates (D-026). Signed out of Supabase (preview deploys) the sample trips show and new ones live only in memory |
| Fares | Fare refresh job (D-017): screen with the SerpApi calendar, price the top 3, keep the best itinerary per window, save snapshots and rankings. Runs when a trip is saved or its search changes, on "Check prices", and daily via Vercel Cron for trips that are due (weekly; every 3 days in the 6 weeks before departure). Stops before a run that would exceed the month's SerpApi searches. Sample trips keep their sample prices |
| Travellers | Done (D-020): people saved in Settings with an age group, preferences and a letter or doodle; who's going on each trip, in the form and the chat; group fares, ranked per person; school holidays and weather. Needs migration 0007 |
| Airlines | Done (D-021, D-033): 96 to pick from, every airline flying from Changi, all off to start, with logos and alliances; a trip none of yours reach lists the ones that do. Needs migration 0008 |
| Supabase schema | `supabase/migrations/0001`–`0012` (apply with `npm run db:push`, or the SQL Editor files) |
| Sign-in | Done (D-014, D-028, D-032): code by email, invite-only, stays signed in; settings and leave saved to Supabase. Off without the Supabase variables (sample data) |
| Hosting | Vercel: `main` is production, every other branch gets a preview |
| Fare fetching (SerpApi) | Adapter (`src/lib/fares/serpapi.ts`): Calendar API to screen (up to 92 dates a search), Flights API to price, operating-carrier filter, free Account API for the allowance. Tested on recorded live responses (`docs/spike-serpapi.md`) and one live run (16 Dec 2026) |
| Chat intake (Claude) | Add trip in chat works (D-018): `/api/chat` returns a reply and a checked draft, saved when confirmed. Needs `ANTHROPIC_API_KEY` and sign-in; otherwise it says it isn't connected. The chat on a saved trip is hidden until it works |
| Usage counts | Opens, chat messages, fare checks, searches and Claude's cost, per person per day (D-031). Read them in Supabase → Table Editor → schema `reports`. Needs migration 0012 |
| Persisted writes | Save, edit, delete, book and pause a trip: done (booking needs migration 0009). Alerts: not yet, so the switch is hidden |

## Structure

```
docs/                         Canonical project docs (copied from leave-docs.zip)
design-system/                Leave design system v1: README, tokens.json, component API docs
public/doodles/               Doodle Icons (CC0) + original travel doodles, drawn as CSS masks
public/airlines/              Airline logos by IATA code (D-021)
supabase/migrations/          Postgres schema from architecture.md §4, with RLS (npm run db:push)
scripts/db.mjs                Runs those migrations with the Supabase CLI and SUPABASE_DB_URL
scripts/airports.mjs          Rebuilds the airport list the chat checks codes against (src/lib/data/airports.json)
scripts/climate.mjs           Rebuilds average temperatures and rain per airport (src/lib/data/climate.json)
scripts/icons.mjs             Draws the app icon and the sign-in email's picture from the doodles
scripts/sql-editor.mjs        Bundles them into one file for Supabase's SQL Editor (supabase/sql-editor/)
src/
  styles/leave/               tokens.css + bundle.css, vendored from the design system unchanged
                              (only the Google Fonts @import is removed; next/font loads the fonts)
  proxy.ts                    Refreshes the session; signed out → /welcome (Next 16's middleware)
  app/auth/confirm/route.ts   Where the sign-in email's link lands
  app/api/trips/[id]/refresh  POST: start a fare refresh for one of your trips (returns the run id at once)
  app/api/trips/[id]/check    POST: price one of the trip's dates now (one search)
  app/api/chat                POST: one turn of the add-trip chat (reply, trip so far, draft); counts the message, never stores it
  app/api/cron/refresh        GET: Vercel Cron, daily 03:17 SGT (vercel.json); refreshes trips that are due
  lib/
    domain/                   Pure, deterministic rules. No React, no I/O.
      dates.ts                UTC ISO-date helpers
      holidays.ts             SG public holidays 2026–27 (seed; refresh_holidays job replaces it)
      leave.ts                countLeave(): leave days, days off, efficiency, per-day pips
      balance.ts              Leave balance per leave year: carry-over, expiry, "days left now"
      days-off.ts             Saturday holidays, employer days off, added holidays; leaveOptions()
      allowlist.ts            Operating-carrier filter, "bags extra"
      airlines.ts             The airlines to pick from, by region, with alliances
      journey.ts              Waits between flights; the "more stops than you asked for" note
      windows.ts              Window enumeration and overlap; school-holiday filter
      people.ts, party.ts     Age groups and preferences; seats and limits for a group
      school.ts               MOE school calendar 2026–27 (add the next year when it's out)
      weather.ts              How hard the heat or cold is, from usual temperatures
      ranking.ts              cost(), Pareto, diversified top 3, archetypes, booking signal, compare()
      settings.ts             Settings type and defaults (λ 200, μ 600, ρ 80, τ 15, …)
      format.ts               Copy rules: S$1,240 · Fri 19 – Thu 25 Nov · 9 h 40
      hue.ts                  Stamp hue from the ISO country code
      domain.test.ts          domain-rules.md test cases, §8 worked example, property tests
    data/                     Places and best seasons, trip drafts, season fit, sample fixtures + golden test
    fares/source.ts           FareSource adapter interface (screen / price)
    fares/serpapi.ts          SerpApi adapter: queries, parsers, operating carrier, Account API
    fares/refresh.ts          The refresh pipeline, pure: plan → screen → choose → price → rank; isDue()
    fares/refresh-db.ts       The job's database side (secret key): runs, windows, snapshots, rankings
    intake/intake.ts          The add-trip chat, pure: prompt, schema, repair turn; claude.ts makes the call
    intake/check.ts           Trip so far → checked draft; runs on the server and on every edit to the card
    trips-store.tsx           Trips context: rows + latest prices (trip_fares); save starts a refresh
    fare-run.ts               useFareRun(): follows a run in fare_refreshes for the finding screen
    people-store.tsx          People context: Supabase when signed in, sample people otherwise
    settings-store.tsx        Settings context: Supabase when signed in, localStorage in sample mode; useRanking()
    auth.tsx                  Who is signed in; send the sign-in link; sign out
    supabase/                 config (env + sample-mode switch), browser, server and admin clients,
                              settings-db.ts (Settings ↔ rows, tested), trips-db.ts (trips + fares ↔ rows)
    use-trips.ts, use-now.ts  Trip summaries, clock, online status
    use-leave.ts              Leave picture from booked + watched trips; balance setters
  components/
    ui/                       Primitives wrapping sdw- classes: Button, Chip, Segmented, TitleTabs,
                              Switch, Slider, Stepper, TopBar, Banner, Sheet, Doodle, Toast, Icon
    leave/                    Product components: DestinationStamp, ActivitySticker, RankSeal,
                              KeyStats, BookingSignal, ArchetypeBadges, AirlineChip, LeavePips,
                              SeasonIndicator, Sparkline, ScoreBreakdown, WindowCard,
                              ComparisonTable, TripCard, ChatThread, Composer, TripSummaryCard,
                              LeaveSettings, OnboardingLeave, CarryFields,
                              SaturdayPolicyField, ExtraDaysOff, UserHolidays, SignIn
    shell/AppShell.tsx        Sidebar (≥ 640 px) and floating tab bar + orb (< 640 px)
  app/                        Next.js App Router screens (below)
```

### Conventions

- Visual values come only from the design system. Components wrap its `sdw-` classes rather than re-specifying them; `src/app/app.css` adds layout and a few screen-specific pieces under an `lv-` prefix.
- Icons are Lucide (`lucide-react`) by the design system's names (`<Icon name="calendar-minus" />`). No emoji. Airline logos are in `public/airlines` (`AirlineLogo`).
- The UI never computes leave or rank itself: it calls `src/lib/domain`.
- Price, Days off and Leave are always shown together as KeyStats tiles, never in one sentence.

## Screens

| Canvas artboard | Route |
|---|---|
| 1 · Home — saved trips | `/` |
| 2a · Add trip — tiles first | `/trips/new` (also `?edit=<id>`, `?goal=`, `?dest=`) |
| 2b · Add trip — chat first | `/trips/new/chat` |
| 3 · Finding windows | `/trips/[id]/finding` |
| 4 · Trip detail — top 3 | `/trips/[id]` (`?w=2` selects No.2 on mobile) |
| 5 · First-run setup | `/welcome` (`?step=1`, `?step=2`) |
| 6 · Settings | `/settings` |
| People you travel with | `/settings/people` |
| 7 · Notifications | `/updates` |
| 8 · Calendar — all windows | `/trips/[id]/calendar` |
| 9 · Why this ranking (sheet) | `/trips/[id]?sheet=why` |
| 10 · Manage trip (sheet) | `/trips/[id]?sheet=manage` |
| 11 · Booked & past | `/trips?tab=booked`, `/trips?tab=past` |
| 12 · Empty, no fares, offline, failed refresh | `/?demo=empty`, `/trips/iceland`, offline banner on `/`, `/trips/taiwan` |
| 13 · Desktop — list, detail (the chat panel is hidden until it works) | `/trips/[id]` at ≥ 1024 px |

2a and 2b were alternatives on the canvas; both are built and link to each other, so either can be dropped.

## Next steps

1. ~~Data spike, fare refresh job~~ done (`docs/spike-serpapi.md`, D-017).
2. ~~Save trips to Supabase~~ done (D-016).
3. ~~Add a trip in chat~~ done (D-018).
4. ~~Travellers~~ done (D-020). ~~Any place, any airline~~ done (D-021). Next: the chat on a saved trip (what-ifs, explain the ranking, change the trip).
5. Scheduled jobs: `refresh_holidays`, `screen_fares`, `price_shortlist`, `rank`.
6. ~~PWA icons~~ done. Offline caching (R10).

## Data credits

- Temperatures and rain: [Meteostat](https://meteostat.net), [CC BY 4.0](https://dev.meteostat.net/license), averaged by month and matched to airports by `scripts/climate.mjs`. Where it has no station: [NASA POWER](https://power.larc.nasa.gov), public domain.
- Foliage, ski, trail and crowded-week dates: sources are listed beside them in `src/lib/data/season-dates.ts`.
- Airports: [OurAirports](https://ourairports.com/data/), public domain.
- School terms and holidays: Ministry of Education, Singapore. Public holidays: Ministry of Manpower, Singapore.
