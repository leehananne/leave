# Decisions and open questions

Format: ID · date · status · decision · why · alternatives.

## Decisions

**D-001 · 2026-11-23 · Accepted — Ranking is deterministic code; the LLM only does intake, season drafting and explanations.**
Why: reproducible, testable, cheap; avoids made-up prices. Alt: LLM ranks directly — rejected.

**D-002 · 2026-11-23 · Accepted — Dollar-denominated effective cost (price + λ·leave + μ·season penalty + …), with a Pareto pre-filter and diversified top 3.**
Why: legible trade-offs, stable under outliers. Alt: min–max normalised weighted sum — rejected (weights are meaningless, unstable rankings).

**D-003 · 2026-11-23 · Proposed — Standalone web app: Next.js PWA + Supabase + scheduled jobs + Claude API.**
Why: reliable data, durable price history, a known stack. Alt: Claude-native artifact + scheduled task (kept for prototyping).

**D-004 · 2026-11-23 · Accepted — Airline allowlist, filtered on the operating carrier of every segment.**
Why: codeshares would otherwise let excluded airlines through. See `domain-rules.md` §3.

**D-005 · 2026-11-23 · Proposed — Two-stage pricing: SerpApi Calendar to screen, SerpApi Flights to price the shortlist, Duffel to confirm (P1).**
Why: Amadeus Self-Service is gone; screening every window on a booking API costs too many calls. SerpApi prices are indicative, so they're labelled as such and confirmed before any booking decision.

**D-006 · 2026-11-23, revised 2026-12-07 · Accepted — Saturday holidays: each person says what their employer gives; default is pay.**
Why: the Employment Act gives another day off or a day's pay for a holiday on a non-working Saturday, and the employer chooses which ([MOM](https://www.mom.gov.sg/employment-practices/public-holidays-entitlement-and-pay)). (The first version said MOM gives nothing; corrected.) Options: pay (no change), a day the company names (a free date), or a day the person picks (+1 to the balance). "Not sure" counts as pay, so leave is never understated. Rules: `domain-rules.md` §1.2.

**D-007 · 2026-11-25 · Accepted — Standalone product; no dependency on Flyt.**
Flyt has been scrapped. Nothing is shared with it: no shared code, tokens or data layer.

**D-008 · 2026-11-25 · Accepted — Allowlist edge cases resolved.**
Allowed: Cathay Pacific (CX), Scoot (TR), Turkish Airlines (TK), EVA Air (BR), China Airlines (CI), Korean Air (KE), Asiana (OZ). Excluded: Qantas (QF), Virgin Atlantic (VS). Scoot fares are flagged "bags extra" so they're compared fairly with full-service fares. See `domain-rules.md` §3.

**D-009 · 2026-11-25 · Accepted — Weekday evening departures cost no leave.**
`departure_day_policy` defaults to `evening`: a weekday departure at or after 19:00 costs 0 leave days; an earlier departure costs a full day. Because leave now depends on departure time, leave days are computed per itinerary, not only per window. See `domain-rules.md` §2.

**D-010 · 2026-11-25 · Accepted — Design system: fresh identity, light + dark, stamps for destinations.**
Bright, airy neutral UI (white cards on warm off-white, black pill CTAs, one terracotta accent), Instrument Serif + Geist, Lucide icon names, liquid glass only on floating layers. Colour lives in stickers: each destination gets a perforated stamp in one of six hues derived from its country code; activities get arch stickers. Doodle layer: Doodle Icons (CC0) plus original travel doodles. Price, days off and leave are always shown as big KeyStats, never in one line. Airlines shown by IATA code, never logos. Built as the Design System artifact (now titled "Leave"); summary in `design-brief.md`.

**D-011 · 2026-11-25 · Accepted — App name: Leave.**
Double meaning: leave Singapore for a holiday, and the leave days it costs. Alternatives considered: Cuti, Pont (from *faire le pont*), Hols, Lepak, Jalan, Wanderleave. Known trade-offs, accepted: "leave" is crowded with HR leave-tracker apps in the stores and is a generic word, so it is hard to search for or own as a trademark — fine for a personal app.

**D-012 · 2026-12-07 · Accepted — Leave balance: per-person rules, one record per leave year, HR balance wins.**
Leave differs by person and employer, and rolls over, so a single "annual leave" number can't hold it. Each person sets a leave-year start, entitlement, carry-over (none / capped / all, with optional expiry) and a reserve; each leave year can override them and records days taken. "Days left now", copied from the HR system, is the main input: it sets an adjustment rather than asking people to rebuild their HR ledger. Booked trips subtract; watched trips only show as "would use". Rules: `domain-rules.md` §5. Considered: logging every day off in the app (too much upkeep; the HR system is already the record), and pricing about-to-expire carried days lower in the ranking (deferred until the basic balance is in use).

**D-013 · 2026-12-07 · Accepted — Employer days off are fixed dates or floating days; one-off holidays can be added by the person.**
Fixed dates (full or half day) change leave counting directly, because the date is known. Floating days (birthday leave) only add to the balance, because no date is fixed. Holidays announced before MOM's dataset updates can be added and are replaced by MOM's entry once it appears. Windows in years MOM hasn't published are marked rather than hidden. Rules: `domain-rules.md` §1.3–1.5.

**D-014 · 2026-12-08 · Accepted — Sign-in: 6-digit email code, invite-only, staying signed in; settings in Postgres.**
Supabase email OTP with `shouldCreateUser: false`, and sign-ups off in Supabase, so only people added in the dashboard can sign in. The session lives in cookies (`@supabase/ssr`, about 400 days) and a Next.js proxy refreshes it on each page request, so nobody is asked to sign in again unless they sign out. The proxy sends signed-out visitors to `/welcome`; the app shell sends anyone who hasn't finished setup (`settings.onboarded_at` empty) to onboarding. Settings, leave years, extra days off and added holidays are written together by one database function (`save_settings`, security invoker, so row-level security still applies), half a second after the last change. Without the Supabase variables (preview deploys) the app keeps running on sample data with no sign-in. Trips stay sample data until the fare pipeline can price a saved trip. Alt: magic link only — rejected, because a link opened in another browser or the mail app's own browser signs in the wrong place; the code works anywhere, and the link is still accepted on the same device (`/auth/confirm`).

**D-015 · 2026-12-10 · Accepted — Task screens fit one screen; no page scroll.**
Welcome and sign-in, onboarding, add trip and finding windows are exactly one screen tall (`100dvh`, class `lv-fit`), so the next action is always in view and nothing hides under the browser's toolbar. What gives as the screen gets shorter, in order: a flexible hero (welcome, finding), then spacing and tile sizes (`clamp()` on `dvh`), then optional extras on short screens (the chat shortcut on add trip, finished steps' details on finding). Onboarding step 1 became two steps ("Your leave", "How leave counts") because the rules card couldn't fit with the balance on a phone. If content still can't fit (tiny screen, large text), the middle region scrolls on its own with a shadow at the cut edge; nothing is clipped. Results and calendar do the same on phones only (`lv-fit-m`): header, No.1/2/3 tabs, month grid and Book stay put, and the window card or the day's list scrolls inside itself. Checked at 375×548, 393×659, 393×852, 360×640 and 1440×900. Alt: shrink everything to fit any screen — rejected, below about 600 px tall text and tap targets would get too small.

**D-016 · 2026-12-16 · Accepted — Saved trips: a fixed list of places, a small best-season table, departure months.**
Trips are rows in `public.trips`, read and written from the browser with the publishable key; row-level security (`owner = auth.uid()`, `owner` filled by the database) keeps them per person, and the browser never sends `owner`. Migration 0005 adds `months`, `local_name`, the refresh fields and checks on lengths, months and activity. Destinations come from a built-in list of 15 countries with cities, airports and local names (`places.ts`); an unknown place is refused rather than guessed, because a wrong airport code wastes searches. "Best season" is a small hand-written table (foliage, skiing, beach, hiking for the countries where it's well known); food and city trips, and pairs with no entry, ask for months instead. Months are **departure** months: the search span runs from the first day of the first month to the last departure plus the longest stay, picking whichever occurrence of the season has more days on sale (330 days ahead), and windows outside the months are dropped. Editing a trip clears its fares so the refresh job reprices it. Without the Supabase variables the sample trips show and added trips live in memory until reload. Alt: free-text destinations resolved by Claude — deferred to the chat intake; a server action for writes — unnecessary while RLS is the guard and nothing secret is involved.

**D-017 · 2026-12-16 · Accepted — Fare refresh: Vercel route + cron, screen one length, price the top 3, pick itineraries by cost.**
The job runs in Next.js route handlers with the Supabase secret key: `POST /api/trips/{id}/refresh` (after a save, or "Check prices"; answers at once and finishes in the background with `after()`), and `GET /api/cron/refresh`, called daily by Vercel Cron, which refreshes trips that are due: weekly, or every 3 days in the 6 weeks before the first departure, at most 3 a day, each trip tried at most once a day. Each run is a row in `fare_refreshes` (stage, counts, searches, error), which the finding screen polls for real progress; snapshots and rankings carry its id, and the trip points at its last finished run, which `trip_fares` (a security-invoker view) shows. Changing what a trip searches for clears its prices (a trigger) and starts a run; a rename doesn't. A run's results are dropped if the trip's search changed while it ran. Pipeline (`refresh.ts`, pure): one calendar search per airport per ≤92 days of departures, screening only the middle trip length (each window takes its departure date's screened price); rank on those; price the top 3 with one Flights search each, replacing windows with no allowlisted itinerary up to 5 searches; of the allowed itineraries keep the one with the lowest ranking cost (fare, leave at its departure time, stops, hours), not the lowest fare, so a slightly dearer evening direct flight beats a morning one-stop. The Calendar API's airline filter returned nothing for SIN–ICN while the unfiltered search priced every day, so an empty filtered calendar is asked once more unfiltered; screening only chooses what to price, and the operating-carrier check on Flights results is unchanged. Before each run the free Account API is checked: a run that could exceed the searches left (the cron also keeps 15 for newly added trips) stops with a message and the last prices stay. Season fit, until `season_scores` exists, is the share of the window's days in the best-season months, or in the person's months (`season.ts`), the same in the job and the app. Typical cost: Japan (3 airports, one season) 6 searches, Seoul 4–5; weekly for 3 trips ≈ 70–80 a month of the Free plan's 250. Alt: Supabase pg_cron + Edge Function (architecture.md §2) — deferred: one runtime and no Vault setup, and Vercel Cron's daily limit on Hobby is enough for weekly refreshes.

## Open questions
1. ~~Name~~ — resolved in D-011 (the project itself stays "see da werld").
2. ~~Allowlist edge cases~~ — resolved in D-008.
3. **λ calibration** — what is a leave day actually worth? Start at S$200; revisit after 2–3 trips.
4. ~~Departure-day default~~ — resolved in D-009.
5. ~~Duffel coverage~~ — moot (8 Dec 2026): Duffel's live API needs a registered company, so it isn't available for a personal app. D-005's confirmation stage needs another route: SerpApi's booking options for the top window, or a deep link to check by hand. The S$20/month fare ceiling now has to be met with SerpApi alone (see the spike).
6. **SerpApi plan** — which quota tier fits the call budget in `architecture.md` §6?
7. **Character illustrations** — the loose black-line characters Anne likes (weightlifter, woman, man with glasses) have no known source; use original doodles unless their source and licence turn up.

## Next steps
1. **Data spike (1 day):** SIN→HND/NRT/KIX for 3 date windows via SerpApi Calendar and SerpApi Flights. Check coverage of the allowlisted airlines, whether the operating carrier is reported, searches used per trip, and what SerpApi's booking options add over the headline price.
   - **Done 10 Dec 2026:** findings in `docs/spike-serpapi.md`. Calendar screening works one airport at a time; the operating carrier comes from the flight number plus `plane_and_crew_by`; fares appear about 330 days ahead; budget plan: one screened trip length, top 3 priced, weekly (~65 searches/month for 3 trips).
2. Implement `domain-rules.md` as a pure, tested module (leave counting, allowlist filter).
3. ~~Design system~~ — first version done (D-010). Next: key screens (Home, Trip detail, Chat) using it.
4. Vertical slice: one trip, end to end, daily refresh, top-3 table.
