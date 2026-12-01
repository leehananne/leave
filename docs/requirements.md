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
| R4 | Fetch fares only for allowlisted airlines, filtered on **operating** carrier for every segment | No itinerary with a non-allowlisted operated segment is ever shown |
| R5 | Daily automatic refresh of prices; store every snapshot | Price history exists per window; "last updated" visible |
| R6 | Score and rank windows; show **top 3**, diversified (no near-duplicate dates) | Ranking reproducible from stored inputs; see `ranking-algorithm.md` |
| R7 | Comparison table: columns = top-3 windows; rows = price, airline/route, leave days, days off, season fit, price trend, score/rank | Readable on 375 px wide mobile and desktop |
| R8 | Explain a ranking ("why is #1 ahead of #2?") | Shows score components per window |
| R9 | Settings: allowlist, λ, season weight, Saturday-holiday policy, departure-day policy, home airport | Changing a setting re-ranks without refetching |
| R10 | Responsive PWA, installable on phone home screen | Lighthouse PWA checks pass |

## P1 — soon after
- Price-drop / "good price" notifications (push or email).
- Booking-confidence: confirm the shortlisted fare via a bookable source (Duffel) and show "confirmed at S$X, <time>".
- Calendar heat-strip of all windows (not just top 3).
- Multiple destinations per trip compared side by side ("Japan or Korea?").
- Manual season overrides from the UI.

## P2 — later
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
4. **What do you want to do?** Free text → mapped to an activity tag (foliage, skiing, beach, food, city, hiking…) used by the season model.
5. **Constraints?** Cabin, max stops, evening departure OK?
6. **Confirm** — show a structured summary card; save on confirm.

Implementation: Claude API with tool use (`create_trip`, `update_trip`, `list_trips`, `explain_ranking`, `set_setting`). The model never writes prices or scores; it only reads them.

## Success metrics
- **Leading:** time to add a trip < 60 s on mobile; I check the dashboard weekly without prompting.
- **Lagging:** at least 2 real trips in 2027 booked from a top-3 window; leave efficiency of booked trips ≥ 2.5 days off per leave day.
