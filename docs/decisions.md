# Decisions and open questions

Format: ID · date · status · decision · why · alternatives.

## Decisions

**D-001 · 2026-11-23 · Accepted — Ranking is deterministic code; the LLM only does intake, season drafting and explanations.**
Why: reproducible, testable, cheap; avoids made-up prices. Alt: LLM ranks directly — rejected.

**D-002 · 2026-11-23 · Accepted — Dollar-denominated effective cost (price + λ·leave + μ·season penalty + …), with a Pareto pre-filter and diversified top 3.**
Why: legible trade-offs, stable under outliers. Alt: min–max normalised weighted sum — rejected (weights are meaningless, unstable rankings).

**D-003 · 2026-11-23 · Proposed — Standalone web app: Next.js PWA + Supabase + scheduled jobs + Claude API.**
Why: reliable data, durable price history, a known stack. Alt: Claude-native artifact + scheduled task (kept for prototyping).

**D-004 · 2026-11-23 · Accepted — Airline allowlist, filtered on the operating carrier of every segment.** *(The airlines on it are now each person's choice: D-021.)*
Why: codeshares would otherwise let excluded airlines through. See `domain-rules.md` §3.

**D-005 · 2026-11-23 · Proposed — Two-stage pricing: SerpApi Calendar to screen, SerpApi Flights to price the shortlist, Duffel to confirm (P1).**
Why: Amadeus Self-Service is gone; screening every window on a booking API costs too many calls. SerpApi prices are indicative, so they're labelled as such and confirmed before any booking decision.

**D-006 · 2026-11-23, revised 2026-12-07 · Accepted — Saturday holidays: each person says what their employer gives; default is pay.**
Why: the Employment Act gives another day off or a day's pay for a holiday on a non-working Saturday, and the employer chooses which ([MOM](https://www.mom.gov.sg/employment-practices/public-holidays-entitlement-and-pay)). (The first version said MOM gives nothing; corrected.) Options: pay (no change), a day the company names (a free date), or a day the person picks (+1 to the balance). "Not sure" counts as pay, so leave is never understated. Rules: `domain-rules.md` §1.2.

**D-007 · 2026-11-25 · Accepted — Standalone product; no dependency on Flyt.**
Flyt has been scrapped. Nothing is shared with it: no shared code, tokens or data layer.

**D-008 · 2026-11-25 · Replaced by D-021 — Allowlist edge cases resolved.**
Allowed: Cathay Pacific (CX), Scoot (TR), Turkish Airlines (TK), EVA Air (BR), China Airlines (CI), Korean Air (KE), Asiana (OZ). Excluded: Qantas (QF), Virgin Atlantic (VS). Scoot fares are flagged "bags extra" so they're compared fairly with full-service fares. See `domain-rules.md` §3.

**D-009 · 2026-11-25 · Accepted — Weekday evening departures cost no leave.**
`departure_day_policy` defaults to `evening`: a weekday departure at or after 19:00 costs 0 leave days; an earlier departure costs a full day. Because leave now depends on departure time, leave days are computed per itinerary, not only per window. See `domain-rules.md` §2.

**D-010 · 2026-11-25 · Accepted — Design system: fresh identity, light + dark, stamps for destinations.**
Bright, airy neutral UI (white cards on warm off-white, black pill CTAs, one terracotta accent), Instrument Serif + Geist, Lucide icon names, liquid glass only on floating layers. Colour lives in stickers: each destination gets a perforated stamp in one of six hues derived from its country code; activities get arch stickers. Doodle layer: Doodle Icons (CC0) plus original travel doodles. Price, days off and leave are always shown as big KeyStats, never in one line. Airlines shown by IATA code, never logos *(logos since D-021)*. Built as the Design System artifact (now titled "Leave"); summary in `design-brief.md`.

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

**D-018 · 2026-12-23 · Accepted — Chat intake: structured output, codes checked against a list, nothing saved until confirmed.**
`POST /api/chat` takes the conversation and the trip so far, and Claude (Sonnet 5.6, low effort) returns the whole trip as it now stands, a reply and up to four quick replies, in one schema-bound answer. Code, not the model, then decides whether the trip is complete and valid, through the same `draftTrip` the form uses (`src/lib/intake/intake.ts`). A complete but wrong trip goes back to Claude once with the reason; if it's still wrong, the person sees the reason instead of the reply. The draft shows as a summary card, and only the person's tap saves it. Places are no longer limited to the built-in list (D-016): Claude picks 1–4 airports in one country, and each code must be an airport with scheduled flights in that country (`airports.json`, from OurAirports, public domain), because a wrong code wastes searches. Months come from the best-season table where it has an entry; elsewhere Claude suggests them, four at most unless the person asks for more, since each 92 days costs another search per airport. The chat can also set exact dates, cabin, stops and a leave cap. It can't skip dates inside the range, and points to Settings for airlines, evening departures and the leave balance. Claude gets no fares or rankings. It does get the home airport, the usual stops and what's typed; leave balances aren't sent. The conversation isn't stored: `chat_messages` rows without a trip would be readable by any signed-in user. Opening a trip with exact dates in the form turns them into months. Measured: 1.5–4.4 s and about US$0.01 a message.
Alt: tool use (`create_trip`, `update_trip`, …, as first planned) — every turn needs both a reply and the trip so far, which is two calls with tools and one without; Opus — slower and dearer for short extraction; streaming — replies are two sentences, so a typing indicator is enough.

**D-019 · 2026-12-23 · Accepted — Sign in with the link in Supabase's own email; the code waits for custom SMTP.**
Changes D-014. Since 3 June 2026 a new Free-plan Supabase project on the built-in email sender can't edit its email templates, so the email carries only Supabase's default link and no code. That link is now the way in: `/auth/confirm` exchanges its `?code=` for a session, and the proxy passes on a link that lands on any other page, because Supabase falls back to the Site URL when the address isn't in Redirect URLs. The link only works in the browser that asked for it, which holds the other half in a cookie (PKCE); opened anywhere else, the person is told so. The code field stays for when the template can carry a code. Custom SMTP brings that back, and is needed anyway before inviting anyone, since the built-in sender only delivers to the project's own team. Alt: set up SMTP now — better on phones, where mail apps open links in their own browser, but it needs an email account and a password from the owner; email and password — one more secret to keep.

**D-020 · 2026-12-23 · Accepted — Travellers: saved people in five age groups, fares for the whole group, ranked per person.**
You save the people you travel with once (Settings → People), then tick who's going on each trip. Each person has an age group, not a birthday: baby 0–1, child 2–11, teen 12–17, adult 18–59, senior 60+. The group sets the fare type and a few preferences you can switch per person: sits on a lap, school holidays only, favour milder months, favour easier journeys. Teens are their own group because they pay adult fares but follow the school calendar.
- **Fares** are searched for the whole group. Checked live on 23 Dec 2026 (2 searches): the price that comes back is the group's total, and two adults and a child cost 2.6 to 4.2 times one adult on the same dates, so multiplying one adult's fare would be wrong. Group results carry no price history, so there's no trend line, and only sometimes a price level (one search had one, three later ones had none). Without a level the price gets no Good, Typical or High label, since any would be a guess.
- **Ranking** uses the average fare per person, so λ, μ, ρ and τ mean the same for one person or five. The group total is the headline price.
- **Leave** counts only the owner's days.
- **School holidays** are a filter: a window that misses a school day isn't searched at all. **Weather** and **easier journeys** only change the cost, and each becomes a Pareto axis when someone going asked for it; otherwise a direct flight could be dropped for a cheaper one with stops.
- **Doodles:** each person's picture is a letter or a doodle they put together, stored as the choices made, never an image. This is the one place doodles are coloured and sit inside buttons, along with the goal tiles.
- **Chat:** Claude also gets the saved people's names and age groups. Every line of the summary card can be edited, and the page checks the trip again after each change.

The Google Flights link can't be relied on to carry the number of passengers, so the booking button says how many to set. Alt: a headcount only — says nothing about what suits the people; exact ages or birthdays — more personal data than the fare types need; ranking on the group total — with four people the fare would drown out leave and season; counting everyone's leave — needs each person's balance and employer rules, so it waits until someone asks for it.

**D-021 · 2026-12-23 · Accepted — Go anywhere, on the airlines you pick: every airline starts off, none is blocked, and a hard-to-reach trip shows its options.**
Changes D-004 and D-008 (the airline lists), D-010 (logos), D-016 (the place list) and D-017 (the searches in a run). It started with St Lucia, which the form refused and which none of the default airlines reach.
- **Airlines** are a list of 64 in eight regions (`airlines.ts`); 96 in nine since D-033. All start off, and onboarding asks for at least one, so the list is a choice rather than a default nobody looked at. No airline is excluded any more, mainland Chinese ones included. The rule in D-004 stands: every segment's operating carrier must be on. People who already had airlines on keep them.
- **Merged airlines** are one entry: Asiana is under Korean Air and Hawaiian under Alaska.
- **Alliances** are shown under each airline and filter the list, for people collecting miles. They don't affect the ranking.
- **Logos** replace the IATA monograms. The files are bundled (`public/airlines`), so nothing loads from another site. Logos are trademarks; using them to name the airline is fine in a private app, and needs another look before a public release.
- **Places:** the form searches every airport with scheduled flights, by country, city, airport name or code (`place-search.ts`). The list from D-016 stays as what shows before anything is typed.
- **Cities with several airports** cost one calendar search instead of one per airport, using the city's Google ID (`metros.ts`). Checked live for London only; if a city's search comes back empty, its main airport is searched instead.
- **Hard-to-reach trips:** if nothing fits the trip's stops, the run tries again with up to 2 and says so on the trip. If the person's airlines still don't go, one search with no airline filter finds which ones do. The trip lists up to six options, each naming the airlines it would be flown with, its alliance and its lowest fare. Turning one on applies to every trip, because it says the person is fine with that airline. The trip stays saved either way.
- **2-stop journeys** are shown flight by flight, with the wait in between and any change of airport.
- **Searches:** a hard-to-reach trip uses at most 6 Flights searches instead of 5.

Two live searches were used (23 Dec 2026): a calendar search for London, and St Lucia with no airline filter. Alt: keep blocking some airlines — the app shouldn't decide that for each person; start with the usual airlines on — people would keep them without choosing; turn an airline on for one trip only — a second list to keep track of; an online place search (Google Places) — needs a key and a request per keystroke, for airports that rarely change.

**D-022 · 2026-12-23 · Accepted — Sign-in is the link only; no code field.**
Changes D-019, which kept the field for later. Supabase's own email never carries a code, so the field asked for something nobody had. With custom SMTP, the template sends a link that works in any browser (`token_hash`), which covers most of what the code was for. Alt: bring the code back with SMTP — may be needed for Leave installed on an iPhone's home screen, because a link in an email opens Safari, not the installed app; decide when that's tested.

**D-023 · 2026-12-23 · Accepted — A trip can be booked or paused, and Updates is worked out from saved fare checks.**
- **Booked:** the person confirms what they booked, starting from one of the top 3, and can change every field, since people book other dates and pay other prices. The booking is one `trips.booking` value. Its leave comes off the balance and its prices are no longer checked. It can be edited or undone.
- **Past:** a booked trip is past the day after its return. That's read from the date, so no job has to move it.
- **Paused:** the daily checks skip it and its leave isn't in "planned". It keeps its last prices and can still be checked by hand.
- **Updates:** each check is compared with the one before it for the same search, both ranked with today's settings. It reports a new No.1, a top-3 price down 5% or more, first prices, or failed checks. One update per check.
- **Hidden until they work:** good-price alerts, the chat beside a saved trip, and Share.
Why: working Updates out from the fare history means nothing extra to store or keep in step, and changing a setting never looks like news. Alt: an `updates` table written by the fare job — needed once alerts are sent, because then what was sent matters. Alt: book in one tap from the window shown — rejected, a wrong date puts the leave balance out.

**D-024 · 2026-12-23 · Accepted — Typing never zooms or shifts the page.**
The rule for every screen is in `design-brief.md` → Typing on a phone. Field text is 16px, which stops iOS zooming in. `KeyboardFit` measures the keyboard and shrinks one-screen pages and sheets to the part still visible.
Why: iOS lays the keyboard over the page, then drags the whole page up to show the field, header included. On iOS, `KeyboardFit` therefore focuses a tapped field itself, without that scroll. The cost is that the first tap puts the caret at the end of the text; a second tap places it. Android needs none of this, because its browser can shrink the page (`interactiveWidget`). Alt: `maximum-scale=1` — it takes pinch zoom away from people who need it, and doesn't stop the page being dragged. Alt: let the page move, then put it back — rejected, the header visibly slides for about a quarter of a second. Alt: `position: fixed` on the page — iOS drags fixed elements too.

**D-025 · 2026-12-23 · Accepted — Special leave is used near its date, before annual leave; Settings is a list of short screens.**
Changes D-013, which treated birthday leave as a floating day on the balance.
- **Special leave** has a date, a number of days and a rule for when it can be used, from "on the day" to "a month either side" or dates the person sets. Trips in range use it first, so dates near a birthday rank higher. It stays out of the annual balance, because the HR system's figure doesn't include it. Rules are in `domain-rules.md` §1.6.
- **Booked trips use it up**; watched trips can all count it until one is booked.
- **On a trip**, yellow marks special leave and red a public holiday, with a legend.
- **Settings:** the long page is split into one screen per subject. "New trips" and "Home airport" are gone: neither could be changed there. So are the per-year leave overrides: "Days left today" does the same job, and "How it adds up" shows each year's sum.

Why: these days are arranged informally and lapse if unused, so the useful thing is a trip that lands on them. Alt: add it to the balance — rejected, any trip in the year would seem able to use it. Alt: a free-text rule — nothing can count leave from it. Alt: reserve it for the best watched trip — rejected, the other trips' leave would change for no visible reason.

**D-026 · 2026-12-24 · Accepted — Season scores come from climate averages and a table of dates; crowds are only a note.**
Replaces the best-season table in D-016 and the Claude-drafted scores planned in `ranking-algorithm.md` §3. Rules and coverage are in `domain-rules.md` §7.
- **Weather** (beach, food, wander, most hiking) is scored from average highs and rain for 1,147 airports. **Foliage, skiing and trail seasons** come from published dates, kept by hand with their sources.
- **Foliage uses the last ten years** where we have them, because the official 1991–2020 dates now run early.
- **Crowded weeks don't lower a score.** The window says "Golden Week crowds".
- **Picked months limit the search**; the season score still ranks the dates inside them.
- **No data:** the form says so and switches to picking months, in the same space, so nothing moves.
- **μ stays S$600.** It's a handicap for comparing windows, not money paid.

Why: the hand-written table covered a few countries and gave whole months the same score, while places can now be anywhere (D-018, D-021). Alt: Claude drafts the scores — rejected, nobody can check where a number came from. Alt: crowds lower the score — rejected, the fare already shows the demand and some people go for the festival. Alt: a forecast — none reaches months ahead.

**D-027 · 2026-12-24 · Accepted — A trip keeps its whole season; each fare check searches what's on sale that day.**
Airlines sell about 11 months ahead. Saving a trip used to cut its last date to that limit for good, so a Tokyo foliage trip saved in December never reached the late-November peak. The trip now keeps the full dates, and each check prices only windows whose outbound and return flights are both on sale. Which year a season falls in is still the one with more days on sale when the trip is saved. Trips saved before this keep their cut date until they're edited.

Why: the watch should improve as dates open, without the person coming back. Alt: move the last date forward in the cron — rejected, the trip would no longer say what was asked for.

**D-028 · 2026-12-24 · Accepted — Sign in with a code in the email; no link.**
Changes D-022, which left this open until Leave could be installed. The email comes from our own template (`supabase/templates/sign-in.html`) and carries only a code, typed into the screen that asked for it. That screen remembers for an hour where the code went, because phones often reload an app while you're in another one.
Why: on an iPhone, a link in an email opens Safari, and an app on the home screen doesn't share Safari's sign-in, so the link could never sign the app in. Some mail systems also open links to scan them, which uses them up. Alt: a link and a code together — rejected, both are one token, so tapping the link in Safari cancels the code the app is waiting for. Alt: passwords — one more secret to keep. The cost is typing six digits. `/auth/confirm` stays for Supabase's own email, which has a link.

**D-029 · 2026-12-24 · Accepted — A first trip comes with a three-card guide, shown while its fares are found.**
The cards say how windows are ranked, where trips are kept, and that fares get checked again. The search's progress shows along the top, the last button opens the top 3 once they're ready, and Skip is always there. It shows once per browser, for someone whose only trip is the one just added (`leave.first-trip` in localStorage). The way back to the list is now a pill button with a house, not a back arrow, matching the guide and the tab bar.
Why: after a first search it wasn't clear that home is where watched trips are kept, and the search takes about a minute anyway. Alt: a tour before the first trip — rejected, there's nothing to point at yet. Alt: pointers over the real screens — they'd have to follow every layout change. Alt: remember it in the database — a migration, to save one repeat on a second device.

**D-030 · 2026-12-24 · Accepted — A trip can be for up to three things, and the way home is pointed out on the real page.**
- *Goals:* pick up to three; the rest fade once three are picked. The first is the main one and gives the trip its stamp. Season fit is the average of the goals, leaving out any with no season there. Nothing is picked to start with.
- *Way home:* the first time someone with one trip sees its results, the page dims around the Trips button, with an arrow and a note. Once per browser (`leave.home-pointer`). The button still works while it's lit. This goes with the guide's second card and changes D-029, which ruled out pointing at real screens: this measures the one button it points at, so it follows the layout.
- *Words:* the key for the leave strip always shows, not only with special leave. Trip length "includes both travel days", instead of "days away, door to door".

Why: the first people to try Leave wanted nature and food together, took the strip and the length for something else, and still didn't find the way back. Alt: one goal, with the other tiles faded — doesn't let them say what they want. Alt: the best of the goals, not the average — then dates that suit only one look as good as dates that suit both. Alt: no limit — with every goal picked, every month looks the same.

**D-031 · 2026-12-25 · Accepted — Leave counts how often it's used, never what's typed.**
One `usage_days` row per person per day (0012): times opened, chat messages and how many failed, what Claude charged, fare checks and SerpApi searches. Coming back after 30 minutes counts as another open. The app counts opens, the chat route counts messages, and the database counts fare checks as they finish, including those from before this. People can read their own row but not change it, and it goes with their account. Two views, `reports.usage_by_person` and `reports.usage_by_week`, are read in Supabase only: the API doesn't serve that schema, because they show everyone's email.
Why: to see whether people come back, and what each person costs, before deciding on prices or an App Store version. Deleting a trip deletes its fare checks, so counting those rows would come out low. Alt: store the chats — rejected, how often doesn't need what was said. Alt: Vercel Analytics — page views, not people, chats or searches. Alt: a usage page in the app — needs an admin role, for one reader.

**D-032 · 2026-12-25 · Accepted — The sign-in email also has a button that opens Leave with the code filled in.**
Adds to D-028; the code stays first. The button goes to `/welcome#otp=…&email=…`, which fills in the code and waits for Sign in to be tapped. That screen also has Copy code, for people who use Leave from their home screen.
Why: typing six digits across two apps was the slow part, and emails can't run a copy button. Opening the link doesn't use the code up, which is what ruled a link out in D-028: a mail scanner can open it, and on an iPhone, where links open the browser and not the app, the code can still be copied over. After the `#`, the code isn't sent to the server or logged. Alt: sign in as soon as the link opens — some scanners run the page too, and an iPhone would sign in the wrong place. Alt: Supabase's own link — it signs in on opening, so the same.

**D-033 · 2026-12-26 · Accepted — The airline list covers every airline flying from Changi; changing it offers to check trips again.**
Changes D-021, whose 64 airlines missed Peach and ZIPAIR. An airline that isn't on the list can't be turned on, and every segment's operating carrier must be on (D-004), so its fares were dropped: in the recorded searches, Peach was the cheapest SIN–KIX fare both times (S$495 against Scoot's S$623 in January, S$709 against S$975 over Chinese New Year), and ZIPAIR the cheapest direct SIN–NRT over Chinese New Year. That is blocking an airline without anyone deciding to, which D-021 ruled out.
- **The list** now has 96 airlines in nine regions: Southeast Asia and South Asia are separate regions now. The 32 new ones are the passenger airlines with routes from Changi in an open route dataset ([Jonty/airline-route-data](https://github.com/Jonty/airline-route-data), read 26 Dec 2026). Among them: Starlux, Air Macau, Peach, ZIPAIR, Jeju Air, T'way, Batik Air, Thai AirAsia, Bangkok Airways, Royal Brunei, Saudia and Drukair. Low-cost airlines are flagged "bags extra". Three entries in the dataset looked wrong and were left out: a rail code, MAXjet and SCAT to Sanya.
- **A test** checks every airline in the recorded Google Flights results that flies from or to Singapore against the list.
- **New airlines start off**, like the rest (D-021). Nobody's list changes.
- **Changing the list** doesn't search saved trips again on its own, because each check spends searches. Instead, Settings → Airlines offers "Check N trips with these airlines" once the list has changed. That checks every watched trip now, rather than at its next weekly check. Paused, booked and past trips are left alone.

Why: the operating-carrier rule makes the list the boundary of what can be found, so the list has to be complete for where people fly from. Alt: let a person turn on any code seen in results, listed or not — needs a name and logo for codes we've never seen; keep it for connecting carriers (a St Lucia trip still meets InterCaribbean). Alt: re-check trips automatically when the list changes — one tap could spend 30 searches.

**D-034 · 2026-12-26 · Accepted — Bags are a label, never an amount.**
Changes D-008, which meant to add a bag fee so low-cost fares compared fairly. A window with a low-cost airline on it shows a "Bags extra" pill, last in the row that says what the window is best for. Tapping it opens a short note: the fee isn't in the price or the ranking, a cabin bag usually adds nothing, and anyone checking a bag should see the airline's fee before booking. The `bagFee` field is gone, along with the S$60 in the sample trips; real fares never had one.
Why: the fee can't be confirmed. SerpApi's booking options gave only "1 free carry-on" for Scoot, with no price for a checked bag, and some people travel with a cabin bag only. The cost: a low-cost fare can be "Cheapest" on its price without bags, and the pill is what says so. Alt: estimate a fee per airline — rejected, a guess would change the ranking. Alt: the pill right under the price — harder to miss, but more weight than most trips need.

**D-035 · 2026-12-26 · Accepted — Say what the numbers are, and check a price on request.**
The first batch from the persona review (docs/backlog.md).
- **Words.** "Dates", not "windows". "Away 7 days" and "Leave 4 days, 3 days free" replace "Days off" and "1.8× leave". The season is in words. A free evening departure has its own mark: "Flies 19:40, no leave".
- **The ranking total is a score**, without S$, with "Lower wins" and what's in it. Days away are shown next to it but still not scored. Gaps for a group say "a person".
- **Estimates look like estimates** on the calendar: below the checked dates, outlined, under "Rough prices, not checked on your airlines yet". **Check price** runs one Flights search for those dates (`POST /api/trips/{id}/check`) and adds the result to the trip's latest run, so it's ranked with the rest. The next scheduled run replaces it like any other price. It keeps the same 15 searches in reserve as the cron. These searches aren't in the usage counts (D-031), which only count whole runs.
- **Booking.** "Check on Google Flights" says where the button goes, and searches the airport the flight lands at. On the way back the app asks once whether the dates were booked.
- **Trip length** has a shortest and a longest, so one exact length is possible.
- **A season with under a week left means the next one**, even if it isn't on sale yet; the form says when prices start.
- **A Saturday holiday before the day the HR figure was typed isn't added again**, as that figure already has it.
Why: the review found the ranking sound but unreadable: costs that looked like fares, and estimates that looked better than No.1. Alt: hide estimates — then nobody could question the ranking. Alt: price every date — up to hundreds of searches a trip.

**D-036 · 2026-12-26 · Accepted — Every public holiday has a sticker on the calendar.**
New Year: fireworks. Chinese New Year: oranges, firecrackers, ang bao, one a day. Hari Raya Puasa: ketupat. Good Friday: hot cross bun. Labour Day: biceps. Hari Raya Haji: mosque with a crescent. Vesak: lotus. National Day: parachute (the Red Lions). Deepavali: oil lamp. Christmas: tree. A holiday the person added: bunting. A Sunday holiday marks the Sunday and the Monday off. A lion dances once across the Chinese New Year days when the month opens, and again when one is tapped; it's off for anyone who asks for less motion.
The drawings are original, coloured, and in code (`components/leave/holiday-art.tsx`), because a one-ink doodle isn't recognisable at 20 px. The holiday's name is always in words too: in the day's label and in the day sheet. This is an exception to "no doodles in data": the sticker says why a day is free, which is data here.
Alt: a sheep for Hari Raya Haji — it is the animal sacrificed, so a cute one could read as flippant. Alt: one dot for every holiday — clear, but says nothing about which.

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
