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
- **Floating**, N days in a given leave year (a day in lieu you pick). Adds to that year's balance as a credit. Credits are outside "days left now", which is the HR system's annual-leave figure. A Saturday holiday dated before that figure was typed is taken to be in it already, so it isn't added again (D-035).
- Settings suggests the common half days ahead (weekday Christmas Eve and Chinese New Year eve).

### 1.4 Holidays the person adds

For a holiday announced before MOM's dataset has it (Polling Day). It counts as a public holiday from the date entered, shown as "Added by you" until MOM's data has a holiday on that date, after which MOM's entry is used and it shows "Confirmed by MOM".

### 1.5 Years not published yet

A year counts as published only when MOM's data has it; holidays the person added don't count. Any window with a day in an unpublished year is marked "Holidays not out yet" (`holidaysPending`): its leave may be overstated.

### 1.6 Special leave (D-025)

Leave an employer gives around a date, such as birthday leave: a name, a date, a number of days, a rule for when it can be used, and whether it comes back every year. Implemented in `src/lib/domain/special.ts`.

| Rule | Usable |
|---|---|
| `day` | On the date only |
| `month` | Any day in the same calendar month |
| `week` · `fortnight` | Up to 7 · 14 days either side |
| `monthEither` | Up to a month either side; the last day of a shorter month |
| `dates` | From and until dates the person sets |

- It covers a trip's leave days inside that range **before** annual leave does. Days that cost nothing already (weekends, holidays, evening departures) never use it.
- Whole days are covered before half days. If two special leaves fit, the one that ends sooner is used first.
- It's **never part of the annual balance**. The balance shows it as "on top"; the ranking sees fewer leave days.
- Each year has its own days, and a range can cross into the year either side. A 29 February date is 28 February in other years.
- **Booked trips use it up**, in order of departure. Until then every watched trip can count it, because only one of them may be booked.

**Test cases:** `special.test.ts`, and "special leave" in `bookings.test.ts`.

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

Only the owner's leave is counted, however many people are going (D-020).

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

Each person picks the airlines they'd fly (D-021). Every airline starts off and none is blocked. It's an allowlist rather than a blocklist, so an airline the app doesn't know is never shown.

**Airlines to pick from:** 96 in nine regions, every passenger airline flying from Changi plus the long-haul ones that connect onwards (D-033), kept in `src/lib/domain/airlines.ts` with each one's alliance. An airline that has merged into another isn't listed separately: Korean Air includes Asiana (OZ), and Alaska includes Hawaiian (HA).

**Low-cost caveat:** Scoot, AirAsia, Jetstar, VietJet, Cebu Pacific and IndiGo fares usually exclude checked bags and meals, so they aren't like-for-like with full-service fares. Flag them as "Bags extra". The fee isn't added to the price or the ranking, because the fare data doesn't give it (D-034).

**Codeshare rule (critical):** filter on the **operating carrier of every segment**, not the marketing carrier on the ticket. With Japan Airlines on and British Airways off, a JL-numbered flight operated by BA is dropped, and so is an SQ-marketed journey with any segment operated by an airline that's off.

**Hard-to-reach trips:** the stops limit gives way before the allowlist does. If no journey fits the trip's stops, try up to 2 stops on the person's airlines and say so. If there's still none, show which airlines would complete the journey and let the person turn them on. Never show a fare on an airline that's off as a result.

**Optional quality gates (settings):** max stops (default 1), max total journey time (default best_duration × 1.5), min connection time (default 60 min), no self-transfer.

## 4. Currency and fare basis
- Store prices in source currency and SGD; convert at fetch time and store the rate used.
- Price = the total for everyone going, round trip, economy unless the trip says otherwise, including taxes. Checked bags aren't added; low-cost fares are flagged (D-034).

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
- **Carry-over** comes from the previous year's left, capped, only if that year is known (it has an entry, or carries from one that does). A year nobody described is not assumed unused. Changing any rule describes the current year, since its balance is on the same screen.
- **Changing a rule** keeps "days left now" as typed. Setup shows next year's total (days a year + carried over) under the rules, so a wrong carry-over setting is visible there.
- A booked trip is past the day after its return date; its leave stays counted (D-023).
- Paused trips are neither subtracted nor shown as "would use".
- Watched (not booked) trips are never subtracted; they show as "would use", and as a reserve warning if booking them all would dip below it.
- Balances can go negative; the UI says by how much.

**Test cases** (`balance.test.ts`): taken + booked, watched as "would use", year boundaries, `asOf`, half days, reserve, uncapped / capped / no carry, unknown previous year, carry chained through a year, carried-first draw and lapse, "days left now" including after a lapse, rule changes keeping "days left now", choosing carry-over without typing it, and a New Year trip split across years.

## 6. Travellers (D-020)

The owner is always going and counts as one adult. Everyone else is a saved person with an age group and preferences. Implemented in `src/lib/domain/people.ts` and `party.ts`.

| Age group | Ages | Fare | Preferences offered (on by default in bold) |
|---|---|---|---|
| Baby | 0–1 | Infant, on a lap or in a seat | **Sits on a lap**, **easier journeys** |
| Child | 2–11 | Child | **School holidays only**, easier journeys |
| Teen | 12–17 | Adult | **School holidays only** |
| Adult | 18–59 | Adult | Milder months, easier journeys |
| Senior | 60+ | Adult | **Milder months**, **easier journeys** |

A preference counts only while the person is in a group that offers it.

**Booking limits:** at most 9 people in one search, and at most one baby on a lap per adult.

### 6.1 School holidays

When someone going has "school holidays only", a window is searched only if it misses no school: every day is in a school vacation, on a weekend, or a public or school holiday. Implemented in `school.ts`.

The vacations primary and secondary schools share (MOE, [2026](https://www.moe.gov.sg/news/press-releases/20250730-school-terms-and-holidays-for-2026) and [2027](https://www.moe.gov.sg/news/press-releases/20260714-school-terms-and-holidays-for-2027)):

| Vacation | From | To |
|---|---|---|
| Year-end 2026 | 21 Nov 2026 | 3 Jan 2027 |
| March | 13 Mar 2027 | 21 Mar 2027 |
| June | 29 May 2027 | 27 Jun 2027 |
| September | 4 Sep 2027 | 12 Sep 2027 |
| Year-end 2027 | 20 Nov 2027 | 31 Dec 2027 |

Dates include the weekends on either side. Schools are also off on 5 Jul (Youth Day), 10 Aug (the day after National Day) and 3 Sep 2027 (Teachers' Day). Children's Day is primary only, so it isn't counted.

- MOE publishes one year at a time. After the last published day no window counts as a school holiday, so **add 2028 when it's out** (usually by August).
- Kindergartens and junior colleges differ by a few days.

### 6.2 Weather

For people who favour milder months. It uses each airport's average daily low and high by month (`src/lib/data/climate.json`, §7.1), averaged over the window. This is the usual climate, not a forecast.

```
heat      = clamp01(max((high − 27) / 8, (low − 20) / 8))
cold      = clamp01((2 − low) / 10)
harshness = max(heat, cold)            # 0 mild … 1 harsh
```
Warm nights stand in for humidity, which the table doesn't have. An airport with no figures isn't weighed. A trip can switch the weather off, for a ski trip say.

### 6.3 Easier journeys

When someone going favours easier journeys, a stop and an extra hour each cost twice as much (`ranking-algorithm.md` §4).

## 7. Season (D-026)

How good each day of a usual year is for an activity at an airport, from 0 to 1. Implemented in `src/lib/data/season.ts`; the dates are in `season-dates.ts`, each with its source. The fare job and the app use the same functions.

### 7.1 Climate table

`climate.json` has average daily low, high and rain by month for 1,147 airports: [Meteostat](https://meteostat.net) (CC BY 4.0) from the nearest suitable station, and [NASA POWER](https://power.larc.nasa.gov) daily data for 2016–2025 where no station has figures. Values slide between the middles of the months. Rebuild with `node scripts/climate.mjs`.

### 7.2 One day's score

```
wet     = clamp01((rain mm/day − 2) / 7)
beach   = (1 − wet) · clamp01((high − 20) / 6)
city    = clamp01(1 − max(0, 16 − high) / 14 − max(0, high − 28) / 8) · (1 − 0.5 · wet)
foliage = clamp01((21 − days from peak) / 14)          # full within a week, gone at three
skiing  = 0 when lifts are shut, else snow depth / deepest month
hiking  = full while trails are open, fading over two weeks either side
```

- **Food and wander** use `city`. So does **hiking** where there's no trail season on file (Japan Alps, Nepal and New Zealand have one).
- **Foliage** covers Japan, Korea except Busan, Beijing and Queenstown. Japan is the 2016–2025 average, because the official 1991–2020 normals now run early. Korea is the 1991–2020 normal for the nearest mountain, as quoted in the news.
- **Skiing** covers Hokkaido, Tokyo and Niigata (Yuzawa), Nagoya (Hakuba), Seoul and Yangyang (Pyeongchang), Queenstown, Christchurch, Sydney and Canberra (Snowy Mountains), Melbourne and Avalon. With no depth figures (Korea, New Zealand, Victoria), snow builds to a date when most runs are open and thins after it.
- **Estimates of ours:** when most runs are open in New Zealand and Victoria, and Nepal's spring counting 0.8 of its autumn.
- **Beach** is weather only. It doesn't know whether a city has a beach.

### 7.3 What follows from it

- **Several cities:** the average, each city once, leaving out those without data. Once a window's flights are known, the airport it lands at.
- **Several goals (D-030):** a trip can have up to three. Each day scores their average, leaving out any with no season there, and the reasons shown are the first two goals'. If a goal has no season at the airport a window lands at, it keeps the trip's average.
- **Words:** in season at 75% or more of the place's best day, out of season under 25%, edge of season between. They're relative to the place: Bangkok's best weeks are in season though they never score above 0.5.
- **Best months:** the run of months around the best one with at least three days at 80% of the place's best, four at most.
- **No season:** a place whose best day is under 0.2, or with no data. The form then asks for months and says why.

### 7.4 Crowded weeks

New Year, Golden Week and Obon in Japan; Lunar New Year in China, Hong Kong, Korea, Taiwan and Vietnam; Labour Day and National Day weeks in China; Chuseok; Songkran. A window touching one says "Golden Week crowds". The score doesn't change. **Lunar dates are typed in for 2027 only: add 2028 with the 2028 holidays.**

**Test cases** (`season.test.ts`): peaks and fades, windows over the new year, several cities, the landing airport, places with no data, several goals, crowded weeks, and the sentences the form shows.
