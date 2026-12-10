# Fare fixtures

`serpapi-*.json` are **hand-made**, shaped after the example responses in SerpApi's docs
(https://serpapi.com/google-flights-api, https://serpapi.com/google-flights-calendar-api). The prices and flights are
not real. The data spike (`scripts/spike/serpapi.mjs`) saves recorded responses to `serpapi/`; tests should move to
those once they exist.
