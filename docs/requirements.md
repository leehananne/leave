# Requirements

## Primary user
Me: Singapore-based, salaried, limited annual leave, travels several times a year, values safety and low hassle over the absolute cheapest fare, plans on phone and laptop.

## Jobs to be done
1. "I want ~7 days in Japan for autumn foliage — show me the best windows across the next 6 months."
2. "Is this a good price, or should I wait?"
3. "Which window gives me the most days off for the least leave?"
4. "Add a trip in under a minute, from my phone, by just talking."

## P0 — MVP
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | Create a trip via chat: destination(s), trip length (fixed or range), date range, activity/intent, cabin, flexibility | Chat produces a valid `trip` record; I can review and confirm before it saves |
| R2 | Enumerate all candidate windows for a trip within its date range | Every (depart, return) pair satisfying length constraints exists as a `window` |
| R3 | Compute leave days and days off per window on the SG calendar | Matches hand calculation for test cases in `domain-rules.md` |
| R4 | Fetch fares only for allowlisted airlines, filtered on **operating** carrier for every segment | No itinerary with a non-allowlisted operated segment is ever shown. When none of the person's airlines go, the trip says which ones do (D-021) |
| R5 | Daily automatic refresh of prices; store every snapshot | Price history exists per window; "last updated" visible |
| R6 | Score and rank windows; show **top 3**, diversified (no near-duplicate dates) | Ranking reproducible from stored inputs; see `ranking-algorithm.md` |
| R7 | Comparison table: columns = top-3 windows; rows = price, airline/route, leave days, days off, season fit, price trend, score/rank | Readable on 375 px wide mobile and desktop |
| R8 | Explain a ranking ("why is #1 ahead of #2?") | Shows score components per window |
| R9 | Settings: allowlist, λ, season weight, Saturday-holiday policy, departure-day policy, home airport | Changing a setting re-ranks without refetching |
| R10 | Responsive PWA, installable on phone home screen | Lighthouse PWA checks pass |
| R11 | Travellers (D-020): save the people I travel with by age group, choose who's going on each trip | Fares are for the whole group; ranking follows their preferences (`domain-rules.md` §6); only my own leave counts |

## P1 — soon after
- Price-drop / "good price" notifications (push or email).
- Booking-confidence: confirm the shortlisted fare via a bookable source (Duffel) and show "confirmed at S$X, <time>".
- Calendar heat-strip of all windows (not just top 3).
- Multiple destinations per trip compared side by side ("Japan or Korea?").
- Manual season overrides from the UI.

## P2 — later
- **Other home countries (stretch, after Singapore works well):** pick a home country and region, and count leave on its public holidays.
  - Source to start from: [Nager.Date](https://date.nager.at/API), free for personal use, no key. Checked 23 Dec 2026: its 2027 dates for Singapore match MOM's, and Hong Kong and Australia (by state) are there. Malaysia, India, Thailand and Taiwan aren't covered, and Indonesia's list has no Hari Raya or Nyepi. So each country is checked against its government's list before it's offered.
  - Also Singapore-only today: weekends (Sat–Sun), what happens when a holiday falls on a weekend, currency, "today", the airline allowlist and the season table's view of what's near.
- Multi-city / open-jaw.
- Miles/award availability alongside cash fares.
- Share a trip view with a travel companion (read-only link).

## Non-goals
- Booking or payment inside the app.
- Hotels and packages.
- Being a general flight search engine — it only answers questions about trips I've defined.

## Chat flow (trip intake)
The chat is a thin intake layer; ranking stays deterministic in code.

1. **Where?** City, country or region ("somewhere in Japan" → candidate airports list to confirm).
2. **How long?** Fixed ("7 days") or range ("5–8 days").
3. **When-ish?** Date range or "next 6 months"; optional must-avoid dates.
4. **What do you want to do?** Free text → mapped to up to three activity tags (foliage, skiing, beach, food, city, hiking…) used by the season model.
5. **Who's going?** Picked up when mentioned ("with my parents"), matched to saved people; never asked for (D-020).
6. **Constraints?** Cabin, max stops, evening departure OK?
7. **Confirm** — show a structured summary card; every line can be edited on the card; save on confirm.

Implementation: Claude API with structured output (D-018): each turn returns the trip so far and a reply, code checks the trip, and the person saves it. The model never writes prices or scores. Not covered yet: must-avoid dates; evening departures are a setting, not part of a trip. The chat about a saved trip (what-ifs, explaining a ranking) is still to build.

## Success metrics
- **Leading:** time to add a trip < 60 s on mobile; I check the dashboard weekly without prompting.
- **Lagging:** at least 2 real trips in 2027 booked from a top-3 window; leave efficiency of booked trips ≥ 2.5 days off per leave day.
