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
- **Saturday holiday** → doesn't move to a weekday automatically. See §1.2.
- Hari Raya dates can be adjusted by official announcement; refresh the dataset monthly.

Implemented in `src/lib/domain/days-off.ts`; every count of leave takes its options from `leaveOptions(settings)`.

### 1.2 Saturday holidays (D-006)

For an employee whose Saturday is a non-working day, the Employment Act gives **another day off or one extra day's salary**; the employer chooses which ([MOM](https://www.mom.gov.sg/employment-practices/public-holidays-entitlement-and-pay)). Each person picks what their employer does (`saturday_ph_policy`):

| Policy | Effect |
|---|---|
| `pay` (default; also "not sure") | No change to leave |
| `company` | The employer names the weekday off; that date counts as a free day (`in_lieu`: Saturday holiday → weekday) |
| `choose` | The person picks the day, so each Saturday holiday adds 1 day to the balance of its leave year |

### 1.3 Employer days off (D-013)

On top of public holidays, per person (`extra_days_off`):
- **Fixed date**, full or half day (Christmas Eve afternoon, a company holiday). A full day costs no leave and shows as a free pip; a half day costs 0.5. A departure or return day that is a half day never costs more than 0.5 under any policy. On a weekend it changes nothing. It is not a public holiday, so it's not in `holidays_covered`.
- **Floating**, N days in a given leave year (birthday leave, a day in lieu you pick). Adds to that year's balance as a credit. Credits are outside "days left now", which is the HR system's annual-leave figure.
- Settings suggests the common half days ahead (weekday Christmas Eve and Chinese New Year eve).

### 1.4 Holidays the person adds

For a holiday announced before MOM's dataset has it (Polling Day). It counts as a public holiday from the date entered, shown as "Added by you" until MOM's data has a holiday on that date, after which MOM's entry is used and it shows "Confirmed by MOM".

### 1.5 Years not published yet

A year counts as published only when MOM's data has it; holidays the person added don't count. Any window with a day in an unpublished year is marked "Holidays not out yet" (`holidaysPending`): its leave may be overstated.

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

## 5. Leave balance

Each person describes their leave once, then corrects it whenever their HR system disagrees. Implemented in `src/lib/domain/balance.ts`; decision D-012.

**Rules (per person, asked at onboarding, editable in Settings):**

| Rule | Meaning | Default |
|---|---|---|
| Leave year start | Month the leave year starts; the year is labelled by the calendar year it starts in | 1 January |
| Days a year | Entitlement from the contract; any single year can override it | 18 |
| Carry-over | None · up to N days · all unused days | None |
| Carry expiry | Date in the next leave year when carried days lapse, or never | Never |
| Reserve | Days to keep back; going below it warns, never blocks | 0 |

**Per leave year (all optional):** entitlement override, carried-in override, days already taken, the date that was read off the HR system (`asOf`), and an adjustment.

**Balance:**
```
available = entitlement + carried in (until it expires) + adjustment − taken − booked trips
```
- Two pools, drawn in date order: carried days first, then this year's. Days already taken are drawn first. Carried days still unused at the expiry date lapse.
- Every leave day of a booked trip is charged to its own date (from the leave counting in §2), so a trip over New Year splits across two leave years.
- Booked trips leaving before `asOf` are assumed to be inside `taken` already.
- **Days left now:** the person types the balance their HR system shows today. The app keeps `taken`, sets `asOf` to today, and sets the adjustment so today's balance equals that number.
- **Carry-over** comes from the previous year's left, capped, only if that year is known (it has an entry, or carries from one that does). A year nobody described is not assumed unused.
- Watched (not booked) trips are never subtracted; they show as "would use", and as a reserve warning if booking them all would dip below it.
- Balances can go negative; the UI says by how much.

**Test cases** (`balance.test.ts`): taken + booked, watched as "would use", year boundaries, `asOf`, half days, reserve, uncapped / capped / no carry, unknown previous year, carry chained through a year, carried-first draw and lapse, "days left now" including after a lapse, and a New Year trip split across years.
