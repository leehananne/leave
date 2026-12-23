# Fare fixtures

`serpapi-*.json` are **hand-made**, shaped after the example responses in SerpApi's docs
(https://serpapi.com/google-flights-api, https://serpapi.com/google-flights-calendar-api). The prices and flights are
not real; they cover cases the live data didn't (an "Operated by" line, an unknown operator, a two-stop trip).
`serpapi/` holds **recorded live responses** from the data spike (10 Dec 2026, `docs/spike-serpapi.md`), with the
search URLs removed. Two more were recorded on 23 Dec 2026 for D-021: `calendar-london-mar` (a city ID instead of an
airport) and `outbound-stlucia-mar` (any airline, up to two stops). Tests use both.
