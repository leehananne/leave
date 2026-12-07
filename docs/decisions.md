# Decisions and open questions

Format: ID · date · status · decision · why · alternatives.

## Decisions

**D-001 · 2026-11-23 · Accepted — Ranking is deterministic code; the LLM only does intake, season drafting and explanations.**
Why: reproducible, testable, cheap; avoids made-up prices. Alt: LLM ranks directly — rejected.

**D-002 · 2026-11-23 · Accepted — Dollar-denominated effective cost (price + λ·leave + μ·season penalty + …), with a Pareto pre-filter and diversified top 3.**
Why: legible trade-offs, stable under outliers. Alt: min–max normalised weighted sum — rejected (weights are meaningless, unstable rankings).

**D-003 · 2026-11-23 · Proposed — Standalone web app: Next.js PWA + Supabase + scheduled jobs + Claude API.**
Why: reliable data, durable price history, a known stack. Alt: Claude-native artifact + scheduled task (kept for prototyping).

**D-004 · 2026-11-23 · Accepted — Airline allowlist, filtered on the operating carrier of every segment.**
Why: codeshares would otherwise let excluded airlines through. See `domain-rules.md` §3.

**D-005 · 2026-11-23 · Proposed — Two-stage pricing: SerpApi Calendar to screen, SerpApi Flights to price the shortlist, Duffel to confirm (P1).**
Why: Amadeus Self-Service is gone; screening every window on a booking API costs too many calls. SerpApi prices are indicative, so they're labelled as such and confirmed before any booking decision.

**D-006 · 2026-11-23 · Accepted — Saturday holidays default to no day off in lieu; configurable.**
Why: MOM gives no substitute weekday for Saturday holidays; treatment is employer-dependent.

**D-007 · 2026-11-25 · Accepted — Standalone product; no dependency on Flyt.**
Flyt has been scrapped. Nothing is shared with it: no shared code, tokens or data layer.

**D-008 · 2026-11-25 · Accepted — Allowlist edge cases resolved.**
Allowed: Cathay Pacific (CX), Scoot (TR), Turkish Airlines (TK), EVA Air (BR), China Airlines (CI), Korean Air (KE), Asiana (OZ). Excluded: Qantas (QF), Virgin Atlantic (VS). Scoot fares are flagged "bags extra" so they're compared fairly with full-service fares. See `domain-rules.md` §3.

**D-009 · 2026-11-25 · Accepted — Weekday evening departures cost no leave.**
`departure_day_policy` defaults to `evening`: a weekday departure at or after 19:00 costs 0 leave days; an earlier departure costs a full day. Because leave now depends on departure time, leave days are computed per itinerary, not only per window. See `domain-rules.md` §2.

**D-010 · 2026-11-25 · Accepted — Design system: fresh identity, light + dark, stamps for destinations.**
Bright, airy neutral UI (white cards on warm off-white, black pill CTAs, one terracotta accent), Instrument Serif + Geist, Lucide icon names, liquid glass only on floating layers. Colour lives in stickers: each destination gets a perforated stamp in one of six hues derived from its country code; activities get arch stickers. Doodle layer: Doodle Icons (CC0) plus original travel doodles. Price, days off and leave are always shown as big KeyStats, never in one line. Airlines shown by IATA code, never logos. Built as the Design System artifact (now titled "Leave"); summary in `design-brief.md`.

**D-011 · 2026-11-25 · Accepted — App name: Leave.**
Double meaning: leave Singapore for a holiday, and the leave days it costs. Alternatives considered: Cuti, Pont (from *faire le pont*), Hols, Lepak, Jalan, Wanderleave. Known trade-offs, accepted: "leave" is crowded with HR leave-tracker apps in the stores and is a generic word, so it is hard to search for or own as a trademark — fine for a personal app.

**D-012 · 2026-12-07 · Accepted — Leave balance: per-person rules, one record per leave year, HR balance wins.**
Leave differs by person and employer, and rolls over, so a single "annual leave" number can't hold it. Each person sets a leave-year start, entitlement, carry-over (none / capped / all, with optional expiry) and a reserve; each leave year can override them and records days taken. "Days left now", copied from the HR system, is the main input: it sets an adjustment rather than asking people to rebuild their HR ledger. Booked trips subtract; watched trips only show as "would use". Rules: `domain-rules.md` §5. Considered: logging every day off in the app (too much upkeep; the HR system is already the record), and pricing about-to-expire carried days lower in the ranking (deferred until the basic balance is in use).

## Open questions
1. ~~Name~~ — resolved in D-011 (the project itself stays "see da werld").
2. ~~Allowlist edge cases~~ — resolved in D-008.
3. **λ calibration** — what is a leave day actually worth? Start at S$200; revisit after 2–3 trips.
4. ~~Departure-day default~~ — resolved in D-009.
5. **Duffel coverage** — do SQ, NH and JL return offers for SIN routes on my account? (Spike.)
6. **SerpApi plan** — which quota tier fits the call budget in `architecture.md` §6?
7. **Character illustrations** — the loose black-line characters Anne likes (weightlifter, woman, man with glasses) have no known source; use original doodles unless their source and licence turn up.

## Next steps
1. **Data spike (1 day):** SIN→HND/NRT/KIX for 3 date windows via SerpApi Calendar, SerpApi Flights and Duffel. Compare coverage of the allowlisted airlines and the gap between indicative and bookable prices.
2. Implement `domain-rules.md` as a pure, tested module (leave counting, allowlist filter).
3. ~~Design system~~ — first version done (D-010). Next: key screens (Home, Trip detail, Chat) using it.
4. Vertical slice: one trip, end to end, daily refresh, top-3 table.
