# Design brief (input to the design system)

> Design system: **"Leave"** (Design System artifact, first version 25 Nov 2026, D-010). It implements this brief; if the two disagree, update this file first.

## Principles
- **Decision first:** the top-3 comparison is the hero; everything else is drill-down.
- **Explainable:** every number can be tapped to see where it came from (source, time, formula).
- **Honest about confidence:** indicative vs detailed vs confirmed prices look different; stale data is visible.
- **Thumb-first on mobile, scannable on desktop.**
- Tone: calm, flat, airy — no gradients, no heavy shadows. Colour comes from stickers and stamps, not from the chrome.

## Visual direction (D-010)
- **Fresh identity.** Light and dark themes.
- **References:** bright, clean grocery-app cards; the airiness and serif voice of a gallery app; liquid-glass floating layers (tab bar, composer, sheet headers); colourful sticker/badge sets and a vintage perforated postage stamp.
- **Destinations get a stamp:** perforated frame, country name, local-script name, activity motif, airport codes, one of six sticker hues derived from the country code.
- **Type:** Instrument Serif (display) + Geist (UI, tabular numerals).
- **Icons:** Lucide names for functional icons (drawn locally in the design system's previews; `lucide-react` in the app).
- **Doodles:** an expressive layer for empty states and filler space — Doodle Icons (Khushmeen Sidhu, CC0; 44 picked plus the full 424-icon library in the design system's assets) and original travel doodles drawn for this app (traveller, planner, passport, boarding pass, stamp, postmark, mountain, leaf, waves, footprints, beach umbrella).
- **App icon:** the welcome screen's traveller on a paper stamp, on tomato. Drawn by `scripts/icons.mjs`; the sign-in email's picture uses the same stamp.
  - **People and goals are the exception (D-020):** a person's picture is a letter or a doodle face they build (hair, extras, one of the six hues), so those doodles are coloured and sit inside buttons, as do the goal tiles.

## Key stats (decided 25 Nov 2026)
For the user, the three numbers that matter are **Price**, **Away** (the trip's duration) and **Leave** (annual leave used). Wherever a window appears they are shown together as big KeyStats tiles (or large aligned rows in the table) — never run together in one line. Under Leave: how many days away cost none ("3 days free"). Flight time is always labelled "flight", never "duration".

For a group the tiles read **All 3 of you** (the group's total), **Away** and **Your leave** (D-020). Costs in "why this ranking" are per person, and say so.

## Screens
1. **Home / trips list** — a card per active trip: destination, best window, key stats (price, days off, leave), booking signal, last updated.
2. **Trip detail** — top-3 comparison table; calendar heat-strip; price trend; "why this ranking".
3. **All windows** — sortable list or heat-strip of every window (Pareto survivors highlighted).
4. **Chat** — intake and edits; ends in a trip summary card whose lines can be edited before saving.
5. **Settings** — one short list with each current value; every item opens its own screen (D-025): annual leave, extra days off, what matters to you (λ / season weight sliders with an example that re-ranks), airlines (logos, filter by alliance), people. From 1024px the list stays beside the open screen. Rows that don't apply are greyed in place, so nothing moves.
6. **People you travel with** (from Settings) — a list of people; a sheet each for their name, age group and preferences, and for their picture.

## Core components
| Component | Notes |
|---|---|
| Key stats | Price · Away · Leave as three tiles; used in window card, comparison table, trip card, leave meter |
| Trip card | Compact and expanded states, both with key stats |
| Comparison table | Desktop: 3 columns × attribute rows. Mobile: 3 stacked or swipeable window cards with the same order |
| Window column/card | Dates, rank seal, key stats, signal, archetype badges (Cheapest, Least leave, Best season, Best value) |
| Price cell | Price, confidence state (indicative / detailed / confirmed), staleness, trend arrow |
| Leave meter | Away and Leave as two tiles, then a pip per day (leave / weekend / evening flight, with a moon / public holiday) with a key under it, and holiday chips |
| Season indicator | 0–1 as a 5-step scale, the reason under it ("1 week after peak colour") and a note for crowded weeks |
| Calendar heat-strip | Days coloured by window cost; public holidays marked with a sticker (D-036), weekends tinted; tap a day to see windows starting then |
| Sparkline | 30-day price history for a window |
| Score breakdown | Stacked bar of cost components (price, leave, season, stops, duration penalty) in SGD |
| Booking signal pill | Good price / Typical / High |
| Chat bubble + summary card | Summary card is editable before confirm |
| Airline chip | Logo in a white tile (D-021), IATA code if there's no file; flag when operating ≠ marketing carrier; "Bags extra" for low-cost airlines |
| Avatar, party row | A person as a letter or doodle on their hue; overlapping avatars and names ("You, Mum and Dad") on trip screens; tappable when choosing who's going |
| Destination stamp, activity sticker, rank seal, doodles | Identity and illustration layer (D-010) |
| Empty / loading / error / stale states | For each data-bearing component |

## Comparison table — row order
Header: rank seal, dates (+ weekday), departure time.
1. Price (SGD), large · confidence · booking signal
2. Away, large
3. Leave, large · special leave used, days free ("3 days free"), or "None needed". Under it, the day strip: a mark per day, with its key
4. Best for (archetypes). "Best overall" only shows when it's the only one
5. Airline(s) and route (stops, flight time)
6. Season fit
7. Trend (sparkline)
8. Overall (effective cost) · the gap to No.1 or No.2, linking to "why this rank"

Mobile window cards use the same order: dates → key stats → best for → details. The booking signal sits under the price. For a group, whose price shows the cost each, it's a badge.

## Responsive behaviour
| Breakpoint | Layout |
|---|---|
| < 640 px | Single column; comparison as stacked/swipeable cards; chat full-screen sheet |
| 640–1024 px | Two columns: trip list + detail, one window at a time as on a phone (three columns don't fit) |
| > 1024 px | Trip list · detail with full 3-column table · chat as side panel |

## Typing on a phone (D-024)
When the keyboard opens, nothing zooms or moves sideways, and the page doesn't shift. Only what sits at the bottom moves, and only up.
- **Text in a field is at least 16px.** iOS zooms the page into anything smaller. Never turn off pinch zoom to avoid this.
- **One-screen pages stay put.** The header keeps its place, the page shrinks to the part above the keyboard, and the middle scrolls if it has to.
- **Sheets sit on the keyboard.** Their title and main button stay in view.
- **Fields near the bottom** (the chat box) rest just above the keyboard. The last message stays just above the field.
- **Closing the keyboard** puts everything back.

Pages that scroll, such as Settings, scroll to the field as Safari normally does. A new screen gets all this by using `lv-fit` or `Sheet`, and `sdw-input` or `sdw-select` for fields. Check it in Safari on an iPhone or the iOS simulator, using a production build: a narrow desktop window has no keyboard.

## Tokens
Defined in the design system: neutral ramp (canvas / surface / sunken / inverse), one accent (terracotta), semantic pairs (good = teal, typical, high = orange-red, stale, error, info), six sticker hues, heat ramp (single-hue, colour-blind safe), breakdown palette, type scale with tabular numerals, 4px spacing, generous radii (cards 24px, pills), flat elevation (shadow only on floating layers), glass, minimal motion.

## Accessibility
WCAG 2.1 AA in both themes (contrast checked in code); never encode price signal or rank by colour alone; table works with a screen reader as a real table on desktop.
