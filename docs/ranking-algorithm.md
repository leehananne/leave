# Ranking algorithm

Deterministic, pure functions; the LLM never ranks. Inputs are stored, so every ranking is reproducible.

## 1. Window enumeration

For a trip with date range `[earliest, latest]` and length set `D` (e.g. {7} or {5,6,7,8}):

```
windows = { (d, d + n − 1) : d ∈ [earliest, latest − n + 1], n ∈ D }
```
Annotate each window with `leave_days`, `days_off`, `holidays_covered` (`domain-rules.md` §2).

Optional pre-filters: drop windows whose `leave_days` exceeds `max_leave` (trip setting), and, when someone going only travels in the school holidays, windows that miss a school day (`domain-rules.md` §6.1).

The range can run past what airlines sell (about 330 days). Each fare check keeps only the windows whose return is on sale that day, so later dates join as they open (D-027).

## 2. Two-stage pricing

1. **Screening (cheap, indicative):** a calendar-style price per departure date for the route (SerpApi Google Flights Calendar engine). Gives `P_screen(w)` for every window.
2. **Shortlist:** take the top K (default 10) windows by preliminary cost using `P_screen`.
3. **Detailed pricing:** for the shortlist only, fetch itineraries, apply the allowlist + quality gates, take the cheapest valid itinerary → `P(w)`, plus carriers, stops, duration, `price_level`. Recompute `L(w)` from the itinerary's actual departure time (a weekday departure at or after 19:00 costs no leave — D-009). Screening assumes an evening departure is available, so it gives an optimistic leave count until detailed pricing confirms it.
4. (P1) **Confirmation:** re-price the final top 3 with a bookable source (Duffel) → `P_confirmed(w)`.

Detailed pricing can show that a cheap screened window has no valid itinerary on allowlisted airlines; it then drops out and the next window is promoted. If none has one, the run tries up to 2 stops, then looks for airlines that do fly there (D-021, `domain-rules.md` §3).

## 3. Season fit

`S(w) ∈ [0, 1]` is the average, over the window's days, of how good each day of a usual year is for the activity at that airport. The daily scores are fixed rules over climate averages and a hand-kept table of dates (`domain-rules.md` §7, D-026); no LLM is involved.
- A trip with several goals uses their average (D-030).
- A trip to several cities uses their average until a window's flights are known, then the airport it lands at.
- When the person picks their own months, only those months are searched, and `S(w)` still ranks the dates inside them.
- With no data for a place and activity, `S(w)` is the share of the window inside the months picked.
- Crowded weeks (Golden Week, Lunar New Year) are a note on the window. They don't change the score: fares already carry the demand.

## 4. Scoring

Effective cost in SGD, lower is better:

```
cost(w) = P(w) / n                 # average fare per person; n = everyone going
        + λ · L(w)                 # leave day shadow price
        + μ · (1 − S(w))           # season penalty
        + ω · H(w)                 # harsh weather; only when someone favours milder months
        + ρ · stops(w)             # per-stop penalty
        + τ · max(0, hours(w) − best_hours)
```

`P(w)` is the group's total fare and `H(w)` is the harshness in `domain-rules.md` §6.2, from 0 to 1. For one person with no preferences set, `n = 1` and the ω term is absent, so solo rankings are unchanged by D-020.

| Param | Meaning | Default |
|---|---|---|
| λ | SGD value of one leave day | 200 |
| μ | SGD handicap between perfect and worst season; used only to compare windows, never paid | 600 |
| ρ | SGD per extra stop | 80 |
| τ | SGD per hour above the fastest valid itinerary | 15 |
| ω | SGD per person between mild and the harshest weather; a constant, not a setting | 360 |

ρ and τ double when someone going favours easier journeys (D-020).

Defaults are placeholders, tuned after the first few real trips. Because every term is in dollars per person, explanations stay legible: "#2 is S$180 cheaper but costs one more leave day (S$200), so #1 wins."

**Why a dollar-denominated cost instead of a normalised weighted sum:** the weights have real meaning, rankings don't shift when an outlier enters the candidate set (min–max normalisation does that), and trade-offs read naturally in the UI.

## 5. Pareto filter

Before ranking, drop any window dominated on all of (P, L, 1−S), plus weather (ω·H) when someone favours milder months and the journey (stops and duration cost) when someone favours easier ones: if another window is ≤ on every axis and < on at least one, it's never a sensible choice whatever the weights. The surviving set is what the "see all windows" view emphasises.

## 6. Top-3 selection with diversity

```
sorted = Pareto survivors ordered by cost ascending
top = []
for w in sorted:
    if all(not overlaps(w, t) and |w.depart − t.depart| ≥ Δ for t in top):
        top.append(w)
    if len(top) == 3: break
```
Δ default = 7 days. If fewer than 3 survive, relax Δ, then fall back to dominated windows, and label them as such.

**Archetype tags** (for UI badges): for each of the top 3, tag it if it is the best of the shortlist on price ("Cheapest"), leave ("Least leave"), season ("Best season") or efficiency ("Most days off per leave day").

## 7. Booking signal
- `price_level` from Google Flights insights (low / typical / high), when available.
- Trend: 7-day and 30-day change of `P(w)` from `fare_snapshots`.
- Label: **Good price** (low level, or ≥ 10% below the window's 30-day median) · **Typical** · **High — consider waiting**. With no level and fewer than 3 history points there's nothing to compare with, so no label shows.
- Staleness: snapshot > 48 h old → shown as stale; screening-only prices are labelled "indicative".

## 8. Worked example (illustrative numbers)
Trip: 9 days, Japan, food trip (season 0.8 throughout), May 2027.

| | W1: 15–23 May | W2: 22–30 May | W3: 1–9 May |
|---|---|---|---|
| Price (SGD) | 1,150 | 980 | 1,400 |
| Leave days | 3 | 5 | 5 (Labour Day falls on Sat) |
| Season fit | 0.8 | 0.8 | 0.8 (note: Golden Week) |
| cost = P + 200L + 600(1−S) | 1,150 + 600 + 120 = **1,870** | 980 + 1,000 + 120 = **2,100** | 1,400 + 1,000 + 120 = **2,520** |
| Rank | 1 · Least leave | 2 · Cheapest | 3 |

## 9. Testing
- Property tests: ranking is invariant to the order of the input windows; raising λ never moves a higher-leave window up.
- Golden tests: fixed snapshots → fixed top 3.
- Leave test cases from `domain-rules.md` §2.
