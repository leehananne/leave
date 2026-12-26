A calm, bright, airy system for a personal fare dashboard. It ranks the three best date windows for a trip by fare, leave spent and season. Colour comes from stickers and stamps, not from the chrome: the UI stays white and quiet so every destination's stamp, and the one accent, carry the colour.

## Principles

- **Decision first.** The top-3 comparison is the hero of every trip. Everything else is a drill-down from it.
- **Explainable.** Every number is tappable (`Source popover`) and shows source, time and formula.
- **Honest about confidence.** Indicative, detailed and confirmed prices look different (`Price cell`). Stale data is always visible (`stale-fg`, `stale-bg`).
- **Thumb-first on mobile, scannable on desktop.**
- **Flat and airy.** Cards rest on `canvas` with no shadow. Only floating layers (tab bar, popovers, toasts, sheets, the orb) get `shadow-float`. No gradients.
- **Colour means something or belongs to a sticker.** Never encode price signal, rank or confidence by colour alone: each one carries an icon and a word too.

## Content fundamentals

- Voice: plain, calm and specific, as if a friend who reads fare tables did the maths for you. Use "you" in UI copy and no "we". The assistant speaks in the first person in chat only.
- Casing: sentence case for everything ("Add trip", "Why this ranking"). Uppercase only on stickers (`sticker-l`, `sticker-s`) and in `overline`.
- Numbers: `S$1,240` (no space, comma thousands, no decimals for fares). Ranges use an en dash: `5–8 days`.
- The three numbers people decide on are **Price**, **Away** (days away = the trip's duration) and **Leave** (annual leave used). Wherever a window is shown, they appear together as KeyStats tiles or aligned columns, never as one inline sentence. Under Leave, say how many days away cost none (`3 days free`). Say "dates", not "window", in UI copy. Call flight time "flight time", never "duration".
- Dates: `Fri 12 Dec`. Ranges: `Fri 12 Dec – Sun 21 Dec`. Add the year only when it isn't the current one. Times use 24-hour clock: `19:40`.
- Time since update: `Updated 2 h ago`, `Updated 3 d ago`. Past the refresh window it switches to `stale-fg` with a clock icon.
- Prices: indicative prices get a `~` prefix in running text ("~S$1,240") and the word "Indicative" in the price cell meta. Never call an indicative price "the price".
- Booking signal words are fixed: **Good price**, **Typical**, **High**. Archetype words are fixed: **Cheapest**, **Least leave**, **Best season**, **Best value** (most days off per leave day).
- No emoji, no exclamation marks, no "Oops". Errors say what failed and what to do next: "Couldn't refresh prices for Japan. Showing yesterday's. Retry".

## Visual foundations

### Colour

- The page is `canvas`. Content sits on `surface` cards with `radius-lg`. Wells inside cards use `surface-sunken`.
- Text is `ink`; secondary text is `ink-muted`. `ink-subtle` is for non-text marks only.
- Primary actions are `surface-inverse` pills (black in light, off-white in dark) with `on-inverse` text. That's the confident, monochrome CTA from the references.
- `accent` (terracotta) is the one accent. Use it for the #1 rank seal, the Add trip orb and selected slider fill, and nothing decorative. Put accent-coloured text in `accent-ink`.
- Semantic pairs always come as fg on bg: `good-fg`/`good-bg` (teal, off the red–green axis), `typical-fg`/`typical-bg`, `high-fg`/`high-bg`, `stale-fg`/`stale-bg`, `error-fg`/`error-bg`, `info-fg`/`info-bg`.
- Sticker colours (`sticker-*-fill`, `sticker-*-ink`, `sticker-paper`) belong to stamps and activity stickers only. They are physical objects, so they keep the same values in dark mode. Never use them for UI chrome or data. **Holiday stickers** (D-036) are the exception for drawings in data: coloured, 48-unit grid, one ink outline, readable at 20 px, always with the holiday's name in words. In dark mode they get a pale cut-out edge.
- Data viz: the heat-strip uses `heat-1`…`heat-5`, a single-hue lightness ramp (cheap → expensive) that survives colour-blindness and greyscale. The score breakdown uses `viz-price`, `viz-leave`, `viz-season`, `viz-stops`, `viz-duration`. Every segment is also labelled with its value.
- Dark mode: set `data-theme="dark"` on `<html>` from `prefers-color-scheme`, with a manual override in Settings. All pairs above hold 4.5:1 (text) or 3:1 (marks, control borders) in both themes.

### Type

- Two families: **Instrument Serif** (`--font-display`) for destinations, dates and titles, the airy gallery voice. **Geist** (`--font-sans`) for UI, numbers and stickers. Both load from Google Fonts (see `components/bundle.css`).
- Display: `display-xl` (empty states), `display-l` (screen titles), `display-m` (title tabs, section titles), `display-s` (window dates), `display-italic` (rank numerals only).
- Text: `title`, `body`, `body-strong`, `label`, `caption`, `overline`.
- Prices use `price-xl`, `price-l`, `price-m` with tabular numerals (`sdw-num` or the style class), so columns of prices align.
- Never set prices or UI controls in the serif. Never set a whole paragraph in italics.

### Space, radius, layout

- 4px base: `space-1` … `space-16`. Screen gutter `space-4` on mobile and `space-10` on desktop. Card padding `space-5` on mobile and `space-6` from `bp-md`.
- Radii: `radius-lg` for cards, `radius-md` for inputs and nested cards, `radius-xl` for sheets and the tab bar, `radius-pill` for every button, chip and pill. Corners are generous; nothing is square except heat-strip cells and pips (`radius-xs`).
- Breakpoints (`bp-md` 640px, `bp-lg` 1024px):
  - Below 640px: single column. The comparison is stacked window cards in table row order. Chat is a full-screen sheet.
  - 640–1024px: trip list plus detail. The table scrolls horizontally with sticky row labels.
  - Above 1024px: list, detail with the full 3-column table, and chat as a side panel.
- Leave air: one idea per card, `space-8` between sections. When in doubt, remove a divider rather than add one.

### Liquid glass

- Glass (`sdw-glass` = `glass-fill` + `blur-glass` + `glass-stroke` + `shadow-glass-edge` + `shadow-float`) is for layers that float over scrolling content: the mobile tab bar, the chat composer, sheet headers and chips over imagery.
- Never put glass on resting cards or on a plain `canvas` with nothing behind it. Glass needs something to blur.
- Text on glass is `ink` at `body` size or larger. `glass-fill` is opaque enough to hold 4.5:1 over white content. Don't lower its alpha.

### Stickers and stamps

- Each destination gets a **stamp** (`Destination stamp`): a perforated frame with an inner ink rule, the country name in `sticker-l` uppercase, the local-script name in the serif, a Lucide motif for the trip's activity, and the airport codes.
- A long name breaks between words or at a hyphen, onto up to three lines, then shrinks to stay inside the ink rule (`src/lib/stamp-name.ts`). It never crosses the rule.
- Hue: one of six (`red`, `tomato`, `mustard`, `olive`, `sky`, `stone`), picked from the ISO 3166 country code (sum of character codes mod 6) so a country always gets the same colour. The trip can override it.
- Ink on paper is the default. Use the `filled` variant (ink on `sticker-*-fill`) for the expanded trip card and empty states.
- **Activity stickers** (`Activity sticker`) are arch-shaped (fully rounded top, `radius-md` bottom). **Rank seals** (`Rank seal`) are rotated circles. Stickers may tilt (−4° to −8°); UI never does.
- Stamps are original artwork built from the frame plus an icon. Don't trace real postage stamps, national emblems or airline marks.

### Motion

- Minimal: `duration-fast` for press and toggles, `duration-base` for sheets, popovers and re-rank reordering, always `easing-standard`. Skeletons pulse gently. Everything stops under `prefers-reduced-motion`.

### States

- Every data-bearing component has four states: **loading** (skeletons the shape of the content), **empty** (serif title, one sentence, one action), **error** (`sdw-banner--error` with Retry, last good data still shown when there is any) and **stale** (`sdw-banner--stale` plus stale timestamps on each price).
- Focus: a 2px `focus` ring with a 2px offset on every interactive element, solid, ≥3:1 on `canvas` and `surface` in both themes.
- Disabled: 40% opacity and `not-allowed`. Never the only signal that something is unavailable: also say why.

## Iconography

- Lucide icon names, 24-grid stroke icons at 2px stroke, 18px in UI (`sdw-ic`), 14px in chips and badges (`sdw-ic--sm`), larger inside stickers.
- Fixed meanings: `plane` (flights), `calendar-days` (windows), `calendar-minus` (leave), `leaf` (foliage), `mountain-snow` (skiing), `waves` (beach), `utensils` (food), `building-2` (city), `footprints` (hiking), `trending-down` (good price), `minus` (typical), `trending-up` (high), `badge-check` (confirmed), `clock` (stale), `info` (source), `luggage` (bags extra), `users` (crowded week), `repeat` (codeshare), `piggy-bank` (Cheapest), `sun` (Best season), `scale` (Best value).
- Airlines are shown by logo in a white tile, light and dark mode alike (`public/airlines`, D-021). An airline without a file gets its IATA code in a monogram (`Airline chip`). Never recolour or redraw a logo.
- No emoji anywhere.

### Doodles (illustrative layer)

- Lucide is the **functional** set: controls, data and anything that carries meaning. Doodles are the **expressive** layer: hand-drawn, monoline, uneven ink, used only where space would otherwise be empty.
- Two sources share one look: **Travel doodles** (originals for this app, `assets/Travel doodles/`) and **Doodle Icons** by Khushmeen Sidhu (CC0, `assets/Doodles/`, full set in `assets/Doodles/library.json`). See the Doodle component.
- Where: empty states, onboarding, the chat welcome, the "no fares" and error states, and as an optional stamp motif at md and lg sizes. Never in tables, cards with data, buttons or navigation.
- How: one doodle per view, 64–160px, drawn as a CSS mask over `var(--ink)` (`sdw-doodle`) so it works in both themes. Never colour a doodle or place it as an `<img>`.
- Exception (D-020): the faces people build for their travellers, and the goal tiles. These may be coloured, small and inside buttons. They are still drawn from masks or inline SVG, never an `<img>`.
- Icons in these previews are drawn locally in `components/bundle.css` under Lucide's names (`<i data-lucide="plane">`), so they render with no network access. The app renders the same names with `lucide-react`.

## Components

Primitives: Button, Chip, SegmentedControl, TitleTabs, TextField, Switch, Slider, TabBar, TopBar, Sheet, SourcePopover, Toast, Banner, Skeleton, EmptyState.

Product: KeyStats, DestinationStamp, ActivitySticker, RankSeal, ArchetypeBadge, BookingSignal, PriceCell, AirlineChip, LeaveMeter, SeasonIndicator, Sparkline, HeatStrip, ScoreBreakdown, WindowCard, ComparisonTable, TripCard, ChatThread, TripSummaryCard, Doodle.

Each component's README lists the data it needs. Class names are prefixed `sdw-`, and all values come from tokens. The React build (Next.js) should wrap these classes rather than re-specify values.
