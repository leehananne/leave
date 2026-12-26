# Backlog

From a persona review on 25 Dec 2026: four reviewers walked `main` at 1a5a300 on a phone-sized screen, in sample mode. Findings marked *(code)* were judged from the source, because sample mode can't sign in, chat or search live fares.

| Persona | Who | What they tested |
|---|---|---|
| **Mei**, 29 | Leave optimiser: 18 days a year, 4 carried over, birthday leave | Leave maths, ranking, calendar, booking |
| **Richard**, 64 | Semi-retired, travels with his wife, large text on an iPhone | Comfort, chat, large text, finding his way around |
| **Priya**, 41 | Two kids (9 and 14), school holidays only | Travellers, group fares, school calendar, sharing |
| **Jun**, 26 | Invited friend with no context and no destination in mind | First run, time to first result, "where should I go?" |

Severity: **Bug** (wrong result), **Major**, **Minor**, **Polish**. ✅ means checked against the code.

**Verdict.** The ranking and leave maths are finished, and good. It feels "almost there" because the screens don't show that maths clearly: the numbers aren't labelled, the controls are buried, and the trip form can't say what people mean.

---

## 1. Bugs

| # | Bug | Where | Found by | |
|---|---|---|---|---|
| B-01 | ✅ **Done (D-035).** **Picking "Dec" late in December picks this December.** `searchSpan` keeps whichever year has more days on sale. On 25 Dec, Dec 2026 has 5 (27–31) and Dec 2027 has none: sales run 330 days ahead, to 20 Nov 2027. A family watching next year's school holidays is watching this week, and the label still says "Dec, Jun 2027" | `src/lib/data/trip-draft.ts:104` | Priya | ✅ |
| B-02 | ✅ **Done (D-033).** **Peach (MM) and ZIPAIR (ZG) aren't in the airline list**, so they can't be turned on. The operating-carrier rule then drops every fare they fly. In the recorded searches, Peach is the cheapest SIN–KIX fare both times (S$495 vs Scoot S$623; S$709 vs S$975 over Chinese New Year), and ZIPAIR is the cheapest direct SIN–NRT over Chinese New Year (S$1,215). Add both as low-cost (bags extra), with logos, and check which other carriers out of SIN are missing | `src/lib/domain/airlines.ts`; fixtures `outbound-osa-*.json`, `outbound-tyo-*.json` | Anne | ✅ |
| B-03 | ✅ **Done (D-035).** **The Book link always searches the trip's first airport.** A window priced into KIX opens a SIN→HND search on Google Flights, at a different price. The booking sheet already uses the real landing airport | `src/app/trips/[id]/trip-detail.tsx:457` | Mei | ✅ |
| B-04 | ✅ **Done (D-034): labelled, not estimated.** **Live fares never include a bag fee.** The pipeline only sets `bagsExtra`; only the sample data has a `bagFee`. So budget airlines rank on a price nobody pays. Where a fee exists, it's one flat amount added to the group total, then split per person | `src/lib/fares/refresh.ts:288`, `src/lib/domain/ranking.ts:93` | Priya | ✅ |
| B-05 | ✅ **Done (D-035).** **A past Saturday-holiday credit is probably counted twice.** In "Left today" mode, credits for the year are added on top of the HR figure whatever their date, so the balance and carry-over come out one day high | `src/lib/domain/balance.ts:375` | Mei | likely |
| B-06 | ✅ **Done (D-035).** "Days left today" can go below zero (−20) | `src/components/leave/balance.tsx:146` | Richard | |
| B-07 | ✅ **Done (D-035).** The "Change what a leave day is worth" button in the Why sheet is squashed to 15 px tall | Why sheet | Mei | |
| B-08 | ✅ **Done (D-035).** Home says "Down S$90 this month" and Updates says "S$82 cheaper" for the same fare, and neither names what it's compared with | `src/components/leave/trips.tsx:69` | Mei, Richard | may be the sample data |
| B-09 | ✅ **Done (D-035).** For groups, "Book for 4 · set Google Flights to 4 people" should say "3 adults and 1 child": Google asks by fare type, and a teen pays the adult fare | `trip-detail.tsx:125` | Priya | |
| B-10 | ✅ **Done (D-035).** The Why sheet says "it lands in season" when both windows are in season (1.00 vs 0.87) | `trip-detail.tsx:311` | Mei | |

## 2. Trust in the ranking (all four personas)

| # | Sev | Problem | Fix |
|---|---|---|---|
| T-01 | Major | ✅ **Done (D-035).** The Why sheet shows totals like S$1,984 vs S$2,072 next to a S$1,180 fare. They're ranking costs that include leave at S$200 a day, but nothing labels them, so they read as prices | Label them "Score: fare + leave at S$200/day + …, lower wins", or show only the differences |
| T-02 | Major | ✅ **Done (D-035).** Calendar estimates look better than No.1: "~S$950, 2 leave days" against No.1 at S$1,180 and 4 leave days. The same ~S$950 repeats for every trip length, and nothing says why it isn't ranked | Dim estimates and say "Rough price, not checked on your airlines". Add "Price this one" |
| T-03 | Major | **Partly done (D-035): the Why sheet shows "Days away 7 vs 5"; it still isn't scored.** Days away aren't in the ranking or its explanation. "Costs 2 more leave days" never says "and 2 more days away". Days away per leave day is the leave optimiser's core number | Add a "Days away 7 vs 5" line. Consider a term or setting for valuing longer trips |
| T-04 | Major | ✅ **Done (D-035).** For groups, "S$58 ahead of No.2" is per person but sits under a group total | Say "S$58 a person", or show the gap as a group total |
| T-05 | Major | Settings → What matters: "A leave day is worth S$200" is per person for groups, and the screen never says so | Add a line for groups, e.g. "S$200 × 4 = S$800 of family fares" |
| T-06 | Minor | ✅ **Done (D-035).** Jargon: "windows", "Screening prices", "Pricing the shortlist", "Season 1.00 / 0.87", "1.8× leave", and an unexplained "~" | Say "dates" or "date options". Show the season in words. Explain "~" as an estimate |
| T-07 | Minor | ✅ **Done (D-035).** "Days off 7 · 1.8× leave" sits next to "Leave 4 days". The evening-departure rule, the app's best idea, is invisible: a free Friday looks like the weekend | Use "Away 7 days / Leave used 4". Give the leave strip a pip and a note for evening flights, e.g. "Fri: leaves 19:40, so no leave" |

## 3. The trip form (all four personas)

| # | Sev | Problem | Fix |
|---|---|---|---|
| F-01 | Major | ✅ **Done (D-035).** The "How long?" stepper slides a fixed range (5–8 → 4–7 …) and loses its width at the ends. It can't do one exact length ("exactly 4"), a long weekend (3–4) or a wide range (6–10) | Separate shortest and longest steppers, or presets: Long weekend, A week, Two weeks |
| F-02 | Major | No leave cap. "I'll take one Friday off" only works in chat (`maxLeave`) | Add "Most leave I'll use", defaulting to "Any" |
| F-03 | Major | No stops or cabin choice. The Manage sheet promises "flights", but the edit form has none, and Settings has no stops row either | Add a Flights row (Direct only / Up to 1 / Up to 2, plus cabin) that stays editable after saving |
| F-04 | Major *(code)* | If nothing fits, the run widens to 2 stops and only says so in a banner, so "nothing with 2 stops" can still bring back 2-stop results | Ask per trip "Allow more stops if nothing fits?", off by default for anyone who favours easier journeys |
| F-05 | Major | Next year's school holidays aren't on sale yet, so the trip shows "0 windows in the school holidays" with a green tick, and the sentence saying when they go on sale is dropped | Show a "Not on sale yet, opens around 20 Nov; we'll start checking then" state |
| F-06 | Minor | "Pick months" starts with the best-season months already picked: March alone took Jun 5 taps. The hint ("Bali is best Jun to Sep") disagrees with the bars (Apr–Oct) | Start empty or add "Clear". Take the hint and the bars from one source |
| F-07 | Minor | With school-holidays travellers going, months with no vacation (Feb, Apr, Jul, Aug, Oct) can still be picked; the error only comes after Find | Mark the months that have school holidays |
| F-08 | Minor | At iPhone 14 height, "How long?" and the school-holidays sentence are below the fold, and the chat line is hidden under 760 px tall | Reorder, or pin "How long?". Keep a small chat entry at every height |
| F-09 | Minor | Place search: tapping the "Tokyo" row collapses the list instead of picking it; "Pick a place" only closes the search; the remove × is 20 px | The row picks, a chevron expands; rename the button "Done"; 44 px hit area |
| F-10 | Minor | One goal has three names: "Wander" on the tile, "City" in the trip header, "Wandering" in chat | Use one word everywhere |

## 4. Navigation, booking and the calendar

| # | Sev | Problem | Fix |
|---|---|---|---|
| N-01 | Major | ✅ **Done (D-035).** "I booked a window" and "Pause watching" are behind a grey "Edit" link (30×22 px). "Book on ANA" actually opens Google Flights and records nothing, and nothing asks when you come back | Rename to "Manage" (44 px). Label the button "Check on Google Flights". Show a "Booked these dates?" banner on return |
| N-02 | Major | The Calendar tab opens the first trip's calendar, not a view of the year | Build a year view (N-08), or move calendar into the trip |
| N-03 | Major | **Partly done (D-036): public holidays are marked; special leave isn't yet.** Public holidays aren't marked on the trip calendar, and neither are special-leave ranges. The design brief asks for both | Red for holidays, yellow for special leave, both in the legend |
| N-04 | Major | ✅ **Done (D-035).** The tab bar has icons only. On Updates, the house shows as the current page | Add labels; fix the current state |
| N-05 | Major | After three guide cards (one says where trips live), the first look at results is dimmed again by the Trips pointer, which says the same thing | Make the pointer a hint that doesn't dim the page and clears on scroll; it was added for Dad's feedback (D-030), so keep it. Use the guide cards to explain how to read results instead |
| N-06 | Minor | ✅ **Done (D-035).** Text links (Edit, Back, Cancel, Use chat) are 22 px tall and light grey | 44 px hit area, darker text |
| N-07 | Minor | The home leave card ("25 of 25 days left · 10 planned") can't be tapped, doesn't show what's left after planned trips, and leaves out birthday leave | Link it to "How it adds up"; add "15 after planned" |
| N-08 | — | *(missing)* A year view: all trips, public holidays, school holidays, special leave and the running balance. Mei, Priya and Richard all expected the Calendar tab to be this | |
| N-09 | Minor | Removing a person re-searches every trip they're on, without saying so | Name the affected trips in the confirm sheet |
| N-10 | Polish | The booking sheet has no return time, and the booked card shows none | Add the return time; it also affects the leave count (Mei, item 6 below) |
| N-11 | Polish | The No.1 tab is tomato when selected; No.2 and No.3 are black | Use one selected style |
| N-12 | Polish | Dark mode: weekend tiles on the calendar are near black on black | Lighter token |

## 5. Onboarding and first run

| # | Sev | Problem | Fix |
|---|---|---|---|
| O-01 | Major *(code)* | Invite-only by email list. A friend opening a forwarded link gets "that email isn't on the list", with no next step | Say who to ask, with a mailto link, or invite links that carry a token |
| O-02 | Major | The welcome screen's only pitch is "More trips, fewer leave days", with no example of what you get | Show one sample result card and one line on what Leave does |
| O-03 | Major | Onboarding steps 1–2 are homework before any value: carry-over, "Saturday holidays · Paid", evening departures. Jun took about 25 taps and 3–4 minutes to reach a clear No.1 | Keep "Days left"; default the rest and move it to Settings, or ask after the first result |
| O-04 | Major | You can't start without a destination: the form rejects "warm" or "anywhere" and sends you to chat, whose examples are Hokkaido and Korea | "Not sure where?": warm, March, short flight → 3–5 places from the season data, with no fare searches. Needs a decision: requirements.md lists "general flight search" as a non-goal |
| O-05 | Minor | You must pick at least one of 64 airlines; the way out, "Turn all on", is a small text link | An "Any airline is fine" option above the list. Needs a decision: D-021 starts every airline off on purpose |
| O-06 | Minor | "Days left today" moves in half-day steps with no typing: 28 taps from 18 to 4. Steppers are 36 px | Tap the number to type it; 44 px |
| O-07 | Minor | Nothing useful shows during the minute-long first search, though leave cost is known before any fares | Show the 3 lowest-leave options, with "prices coming" |
| O-08 | Minor | Form to chat: `?q=` is filled in but not sent. When chat is off, it says "use the form instead", which is the screen you just left | Send automatically; hide chat entry points when chat isn't connected |
| O-09 | Minor | Birthday leave is hidden under "Extra days off · None yet" and isn't offered in onboarding | Rename the row; offer it as optional in onboarding |

## 6. Large text and small phones (Richard)

| # | Sev | Problem | Fix |
|---|---|---|---|
| A-01 | Major | All 54 font sizes are fixed pixels, with no rem, so iPhone Larger Text does nothing. An app added to the home screen has no Safari text-size menu either ✅ | rem type tokens plus `-apple-system-body`, then re-check every `lv-fit` page at 130% and 160% |
| A-02 | Major | On the trip page (`lv-fit-m`), the window card gets whatever height is left: 99 px on an iPhone SE in Safari, 36 px at 125% zoom, so the dates and price disappear. At 150% the price reads "S$ 1,18" and the Book button runs off the edge. Group trips with a stale-prices banner are hit first | Below about 600 px tall, let the page scroll; shrink the header; wrap the tiles. Needs a decision: relaxes D-015's no-scroll rule |
| A-03 | Major | The chat box is one line, so a long sentence scrolls out of view before you send it | Text area that grows to 5 lines, still 16 px |
| A-04 | Minor | At 150%, onboarding and the Add-someone sheet are cramped: chips are clipped and switches fall below the fold | Stack labels; wrap chips |

## 7. Missing, by persona

**Mei, leave optimiser**
1. Year view (N-08).
2. Days away in the ranking (T-03).
3. Exact length and a leave cap in the form (F-01, F-02).
4. A holiday-bridge finder, e.g. "Deepavali: 1 leave day gives you 4 days off".
5. Price trend on phones: the sparkline is desktop-only (`windows.tsx:220`).
6. Return arrival time in the leave count: landing at 07:20 on a Thursday still costs that Thursday.
7. Recording an airline outside your list in the booking sheet.

**Richard, semi-retired**
1. Comfort settings for himself: "You" in Settings → People has no age group or preferences.
2. A comfort weight in What matters: stops and flight time (ρ, τ) can't be set.
3. A stops limit he sets himself, which stays a hard limit (F-03, F-04).
4. A "don't count leave" mode: skip onboarding steps 1–2, set λ=0, hide the balance and the leave strip.
5. Large text (A-01).
6. Arrival times and "avoid overnight flights": a 19:40 departure landing about 03:45 ranks No.1.
7. A spring, blossom or mild-weather goal.
8. A full-service-only filter.

**Priya, family planner**
1. Sharing with her partner: a read-only link, or an .ics file for a booked trip. Hidden by D-023.
2. The real cost for 4 with bags. Not possible with this fare data; low-cost fares are labelled instead (D-034).
3. A visible school-holiday calendar: the dates, the year, and why a date was ruled out.
4. A "not on sale yet, we'll watch it" state (F-05).
5. Dates to avoid ("Raj can't do 1–7 Jun").
6. Some "book now?" signal for group fares, which get no price level or trend (D-020).
7. Other school calendars: kindergarten, JC, international.

**Jun, first-timer**
1. A way to start without a destination (O-04).
2. A way to ask for an invite (O-01).
3. Something useful during the first search (O-07).
4. Comparing places side by side ("Bali or Phuket?"): P1 in requirements.md.
5. Share or invite a friend.

## 8. Keep as they are

- The Why sheet adds up to the dollar, and "What would flip it (S$244)" links straight to the setting.
- The leave model: carry-over cap and expiry, Saturday-holiday policies, special-leave rules with a preview, suggested half days.
- People setup: age groups mapped to fare types, school holidays on by default for kids, "No birthday needed".
- Group wording is consistent: "All 3 of you", "Book for 3", "Paid for all 3".
- Every task screen fits one screen at standard text size; fields are 16 px, so typing never zooms.
- The chat summary card: every assumption is a line you can edit, and nothing saves without a tap.
- Clear failure states, and the look: stamps, doodles and the finding animation.

## Suggested order

1. **Bugs and trust:**
   - B-01 to B-10
   - T-01 to T-04, T-06
   - N-01, N-03, N-04, N-06
   - F-01
2. **The form:** F-02 to F-10.
3. **Needs a decision first:**
   - year view (N-08)
   - comfort settings for "You" (Richard 1–2)
   - large text (A-01, A-02; affects D-015)
   - lighter onboarding (O-03, O-05; affects D-021)
   - sharing (affects D-023)
   - suggested places (O-04; affects a requirements.md non-goal)
