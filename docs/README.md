# Leave — source of truth

> App name: **Leave** (decided 25 Nov 2026, D-011): leave Singapore for a holiday, on the fewest leave days. Status: **architecture defined, design system v1 done** (D-010).
> Owner: Anne. This folder is the canonical context for the project; if a chat contradicts these files, these files win until updated.

## One-liner
A self-updating, mobile + laptop dashboard that tracks flight prices on the airlines you pick, counts the annual leave each trip window costs against the Singapore public-holiday calendar, and ranks the three best date windows per trip by price, leave and season. Trips are added through a short chat.

## Why
Existing tools (Google Flights, Skyscanner) optimise for price on fixed dates. They do not know:
- which airlines I'm willing to fly (safety and reliability first),
- what a trip costs me in **leave days**, given Singapore public holidays,
- whether the dates suit **what I want to do** at the destination (season, crowds).

This product answers: *"For a ~N-day trip to X to do Y, which three date windows give the best combination of fare, leave spent and season — and is now a good time to book?"*

## Doc map
| File | What it holds | Change frequency |
|---|---|---|
| `README.md` | Vision, scope, status, doc map, glossary | Rare |
| `requirements.md` | Users, P0/P1/P2 requirements, chat flow, non-goals, success metrics | Per milestone |
| `domain-rules.md` | Leave counting, SG holiday rules, airline allowlist, codeshare handling | When rules change |
| `ranking-algorithm.md` | Window enumeration, scoring formula, Pareto, diversity, season model, worked example | When the algorithm changes |
| `architecture.md` | System pipeline, stack, data sources, data model, jobs, API budget | Per milestone |
| `design-brief.md` | Inputs for the design system: visual direction, key stats, screens, components, responsive rules, states | Before/through design |
| `decisions.md` | Decision log (ADR-lite) and open questions | Every decision |

The design system itself (tokens, brand book, component previews, doodles) lives in the "Leave" Design System artifact.

## Scope at a glance
**In:** round trips from SIN · airline allowlist, picked by each person · leave-day maths on the SG calendar · season fit per destination + activity · top-3 ranked windows · price history and trend · chat to create/edit trips · responsive PWA.
**Out (for now):** booking/payment · hotels · multi-origin group trips · price-drop push alerts (P1) · multi-city itineraries (P2).

This is the only active product in the "see da werld" project; the earlier Flyt idea has been scrapped and nothing here depends on it.

## Glossary
- **Window** — a concrete (depart date, return date) pair for a trip. "Dates" on screen (D-035).
- **Leave days (L)** — weekdays inside a window that are not public holidays (rules in `domain-rules.md`).
- **Days off** — total calendar days of the window (the trip's duration). "Away" on screen.
- **Leave efficiency** — days off ÷ leave days.
- **Season fit (S)** — 0–1 suitability of the destination for the chosen activity during the window.
- **λ (lambda)** — what one leave day is worth to me in SGD; converts leave into money for ranking.
- **Allowlist** — airlines permitted on *every operated segment*.
- **Screening vs pricing** — cheap, indicative calendar prices used to shortlist windows vs detailed itinerary prices for the shortlist.
