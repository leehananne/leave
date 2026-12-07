# Leave

Leave Singapore for a holiday on the fewest leave days. For each trip, Leave ranks the three best date windows by fare, leave spent and season, on a curated airline allowlist and the Singapore public-holiday calendar.

`docs/` is the source of truth (vision, requirements, domain rules, ranking, architecture, decisions). `design-system/` is the "Leave" design system v1 (D-010). If the code disagrees with them, the docs win until they are updated.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # domain + golden ranking tests (vitest)
npm run lint     # type-check
npm run build
```

## Status

| Layer | State |
|---|---|
| Domain rules (leave counting, SG holidays, allowlist, windows) | Done, pure and unit-tested (`src/lib/domain`) |
| Employer days off (Saturday holidays, extra days, added holidays, unpublished years) | Done, tested (`days-off.ts`); in Settings and onboarding |
| Leave balance (per-person rules, carry-over, "days left now") | Done, tested (`balance.ts`); Settings, onboarding, Home and sidebar use it |
| Ranking (cost, Pareto, diversified top 3, archetypes, signal, "why") | Done, tested, runs live in the browser so settings re-rank instantly (R9) |
| Screens 1–13 from the "Leave — example screens" canvas | Built, responsive (< 640 / 640–1024 / > 1024 px), light + dark |
| Data | Seed fixtures behind `src/lib/data/repo.ts`, shaped like the Postgres schema |
| Supabase schema | `supabase/migrations/0001_init.sql`, `0002_leave_balance.sql`, `0003_days_off.sql` (not applied yet) |
| Hosting | Vercel: `main` is production, every other branch gets a preview |
| Fare fetching (SerpApi, Duffel) | Interface only (`src/lib/fares/source.ts`) |
| Chat intake (Claude tool use) | UI built; replies are a stub until the route exists |
| Persisted writes (save trip, booked, delete) | Not yet; those buttons say so in a toast |

## Structure

```
docs/                         Canonical project docs (copied from leave-docs.zip)
design-system/                Leave design system v1: README, tokens.json, component API docs
public/doodles/               Doodle Icons (CC0) + original travel doodles, drawn as CSS masks
supabase/migrations/          Postgres schema from architecture.md §4, with RLS
src/
  styles/leave/               tokens.css + bundle.css, vendored from the design system unchanged
                              (only the Google Fonts @import is removed; next/font loads the fonts)
  lib/
    domain/                   Pure, deterministic rules. No React, no I/O.
      dates.ts                UTC ISO-date helpers
      holidays.ts             SG public holidays 2026–27 (seed; refresh_holidays job replaces it)
      leave.ts                countLeave(): leave days, days off, efficiency, per-day pips
      balance.ts              Leave balance per leave year: carry-over, expiry, "days left now"
      days-off.ts             Saturday holidays, employer days off, added holidays; leaveOptions()
      allowlist.ts            Operating-carrier filter, exclusions, "bags extra"
      windows.ts              Window enumeration and overlap
      ranking.ts              cost(), Pareto, diversified top 3, archetypes, booking signal, compare()
      settings.ts             Settings type and defaults (λ 200, μ 600, ρ 80, τ 15, …)
      format.ts               Copy rules: S$1,240 · Fri 19 – Thu 25 Nov · 9 h 40
      hue.ts                  Stamp hue from the ISO country code
      domain.test.ts          domain-rules.md test cases, §8 worked example, property tests
    data/                     Read-side repository (fixtures today, Supabase later) + golden test
    fares/source.ts           FareSource adapter interface (screen / price)
    settings-store.tsx        Settings context (localStorage for now) + useRanking()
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
                              SaturdayPolicyField, ExtraDaysOff, UserHolidays
    shell/AppShell.tsx        Sidebar (≥ 640 px) and floating tab bar + orb (< 640 px)
  app/                        Next.js App Router screens (below)
```

### Conventions

- Visual values come only from the design system. Components wrap its `sdw-` classes rather than re-specifying them; `src/app/app.css` adds layout and a few screen-specific pieces under an `lv-` prefix.
- Icons are Lucide (`lucide-react`) by the design system's names (`<Icon name="calendar-minus" />`). No emoji, no airline logos.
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
| 7 · Notifications | `/updates` |
| 8 · Calendar — all windows | `/trips/[id]/calendar` |
| 9 · Why this ranking (sheet) | `/trips/[id]?sheet=why` |
| 10 · Manage trip (sheet) | `/trips/[id]?sheet=manage` |
| 11 · Booked & past | `/trips?tab=booked`, `/trips?tab=past` |
| 12 · Empty, no fares, offline, failed refresh | `/?demo=empty`, `/trips/iceland`, offline banner on `/`, `/trips/taiwan` |
| 13 · Desktop — list, detail, chat panel | `/trips/[id]` at ≥ 1024 px |

2a and 2b were alternatives on the canvas; both are built and link to each other, so either can be dropped.

## Next steps

1. Data spike (decisions.md): SerpApi Calendar + Flights and Duffel for SIN→HND/NRT/KIX; implement `FareSource`.
2. Apply the migration on Supabase, add magic-link auth, move settings and trips off localStorage/fixtures.
3. `/api/chat` route with Claude tool use (`create_trip`, `update_trip`, `list_trips`, `explain_ranking`, `set_setting`).
4. Scheduled jobs: `refresh_holidays`, `screen_fares`, `price_shortlist`, `rank`.
5. PWA icons and offline caching (R10).
