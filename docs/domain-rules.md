# Domain rules

These rules are deterministic and must be unit-tested. The ranking depends on them.

## 1. Singapore public holidays

**Source of truth:** MOM, published as a dataset on data.gov.sg (one dataset per year, CSV/API). Load each year when published (MOM usually publishes in June for the following year). Store in `holidays` with `source_url` and `fetched_at`.

**2027 gazetted holidays (MOM, 18 Jun 2026):**

| Date | Day | Holiday |
|---|---|---|
| 1 Jan 2027 | Fri | New Year's Day |
| 6 Feb 2027 | Sat | Chinese New Year |
| 7 Feb 2027 | Sun | Chinese New Year (day 2) → **Mon 8 Feb** is the public holiday |
| 10 Mar 2027 | Wed | Hari Raya Puasa |
| 26 Mar 2027 | Fri | Good Friday |
| 1 May 2027 | Sat | Labour Day |
| 17 May 2027 | Mon | Hari Raya Haji |
| 20 May 2027 | Thu | Vesak Day |
| 9 Aug 2027 | Mon | National Day |
| 28 Oct 2027 | Thu | Deepavali |
| 25 Dec 2027 | Sat | Christmas Day |

Re-verify against the live dataset before relying on this table.

**Rules:**
- **Sunday holiday** → the following Monday is a public holiday (use the observed date MOM publishes; don't derive it if MOM states it).
- **Saturday holiday** → no automatic weekday off; treatment is employer-dependent. Setting `saturday_ph_policy`:
  - `none` (default) — no extra day off,
  - `in_lieu` — I get a day in lieu; I choose which weekday to attach to a window (counts as a free weekday when it falls inside the window).
- Hari Raya dates can be adjusted by official announcement; refresh the dataset monthly.

## 2. Leave counting

For a window from `depart` to `return` inclusive:

```
leave_days(w) = Σ over days d in [depart, return] of
                  1  if d is Mon–Fri AND d ∉ public_holidays_observed
                  0  otherwise
                − departure_adjustment
days_off(w)   = (return − depart) + 1
efficiency(w) = days_off / max(leave_days, 0.5)
```

**Departure-day policy** (`departure_day_policy`):
- `evening` (default): a weekday departure after 19:00 costs 0 leave (I work that day). Applies only when the chosen itinerary departs after the cutoff; an earlier weekday departure falls back to `full`.
- `full`: a weekday departure costs a full leave day.
- `half`: costs 0.5.
The same options apply to the return day (`return_day_policy`, default `full`; a red-eye arriving early on a weekday morning may still cost a day).

**Test cases (must pass):**
| Window | Expected leave | Days off |
|---|---|---|
| Sat 15 May – Sun 23 May 2027 | 3 (Tue 18, Wed 19, Fri 21) | 9 |
| Sat 20 Mar – Sun 28 Mar 2027 | 4 (22–25 Mar; 26 is Good Friday) | 9 |
| Fri 5 Feb – Mon 8 Feb 2027 | 1 (Fri 5; Sat/Sun weekend + CNY, Mon 8 observed) | 4 |
| Sat 7 Aug – Mon 9 Aug 2027 | 0 | 3 |

## 3. Airline allowlist

Goal: safety and least hassle. Allowlist rather than blocklist so new carriers are excluded by default.

**Allowed (initial):**
| Region | Airlines (IATA) |
|---|---|
| Singapore | Singapore Airlines (SQ), Scoot (TR) |
| Hong Kong | Cathay Pacific (CX) |
| Taiwan | EVA Air (BR), China Airlines (CI) |
| Korea | Korean Air (KE), Asiana (OZ) |
| Japan | ANA (NH), Japan Airlines (JL) |
| Middle East | Qatar Airways (QR), Emirates (EK), Etihad (EY) |
| Türkiye | Turkish Airlines (TK) |
| Europe | KLM (KL), Air France (AF), Lufthansa (LH), SWISS (LX), Austrian (OS), Finnair (AY), other European full-service carriers by explicit addition |

**Excluded:** Mainland Chinese carriers (e.g. CA, MU, CZ, HU, 3U, MF, ZH, HO), British Airways (BA), American Airlines (AA), Qantas (QF), Virgin Atlantic (VS).

**Scoot (low-cost) caveat:** fares usually exclude checked bags and meals, so they aren't like-for-like with full-service fares. Flag Scoot itineraries as "bags extra" and, where the source exposes it, add the bag fee before ranking.

**Codeshare rule (critical):** filter on the **operating carrier of every segment**, not the marketing carrier on the ticket. A JL-numbered flight operated by BA or AA is excluded. An SQ-marketed itinerary with any segment operated by a non-allowlisted airline is excluded.

**Optional quality gates (settings):** max stops (default 1), max total journey time (default best_duration × 1.5), min connection time (default 60 min), no self-transfer.

## 4. Currency and fare basis
- Store prices in source currency and SGD; convert at fetch time and store the rate used.
- Price = per adult, round trip, economy unless the trip says otherwise, including taxes, checked bag included where the source exposes it (flag when unknown).
