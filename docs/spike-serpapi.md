# Data spike: SerpApi Google Flights (10 Dec 2026)

13 live searches, SIN → Tokyo (HND/NRT) and Osaka (KIX), Free plan (250 searches/month). Raw responses are in
`src/lib/fares/fixtures/serpapi/` and the adapter's tests run on them. Script: `scripts/spike/serpapi.mjs`.

## What we learned

| Question | Answer |
|---|---|
| Is there a cheap way to screen dates? | Yes. `google_flights_calendar` prices **every departure date in a range** (60 dates in one search) for one trip length, with `low_price` flags. |
| Calendar with two airports (`HND,NRT`)? | **No results.** One airport per search works. The Flights API does accept several. |
| Do `include_airlines` and `stops` work? | Yes, on both engines. With the allowlist, all 19 Tokyo results were allowlisted airlines; without it the cheap end was ZIPAIR, Peach, Philippine Airlines. |
| Is the operating carrier reported? | Yes, implicitly. Codeshares are listed under the **operating** airline's own flight number, sellers in `ticket_also_sold_by` (SQ 12 also sold by ANA). When someone else flies the number, `plane_and_crew_by` says who (ANA flights flown by **Air Japan**). The docs' "Operated by …" line never appeared in 80 segments. |
| How far ahead? | Feb 2027 priced; **19 Nov 2027 (344 days out) returned nothing.** Screening stops at 330 days (`SALE_HORIZON_DAYS`). |
| Price signal? | `price_insights`: lowest price, level (low/typical/high), typical range, and ~61 days of price history per search. |
| Return flights and booking? | Return flights cost a second search (`departure_token`), booking options a third (`booking_token`): seller, fare, `marketed_as`, bag allowance ("1 free carry-on" on Scoot), and a booking request. |
| Speed | 1–11 s per search. |

## Decisions taken in the adapter (`src/lib/fares/serpapi.ts`)

- The calendar searches one airport at a time and keeps the cheapest airport per date pair.
- `include_airlines` = allowlist (minus excluded) on every search; the per-segment operating check (D-004) still runs.
- The operating carrier is `plane_and_crew_by`, else an "Operated by" line, else the flight number's airline.
  A parent's wholly owned subsidiary flying under the parent's number counts as the parent
  (Air Japan, ANA Wings → NH; J-Air → JL). Any other operator we can't map is excluded.
- "No results" is an empty answer, not an error.

## Search budget (250/month on the Free plan)

Per trip refresh: **calendar** 1 search × airports × trip lengths screened, plus **Flights** 1 search per window priced
(all airports in one search). Return flights and booking options only on demand, for a window the person opens.

| Plan | Per refresh (Japan: HND + NRT, one length, top 3 priced) | Weekly, 3 trips | Twice weekly in the last 6 weeks |
|---|---|---|---|
| Searches | 2 + 3 = 5 | ~65/month | ~+40/month for a trip that close |

So: screen **one trip length** (the middle of the range; Flights prices the exact lengths), price the **top 3**, weekly.
That leaves room in 250 for on-demand return and booking lookups. Screening every length (5–8 days = 4) would
quadruple the calendar cost.

## Still open

- Bag fees: booking options give the allowance as text, not a price; D-008's bag fee stays a setting for now.
- One-way pricing (`type=2`) wasn't tested.
