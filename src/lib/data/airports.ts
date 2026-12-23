import byCountry from "./airports.json";

/**
 * Airports with scheduled flights, by country (OurAirports, public domain; rebuild with scripts/airports.mjs).
 * Server only: 4,000 codes the browser doesn't need.
 */
const COUNTRY = new Map(Object.entries(byCountry).flatMap(([country, codes]) => codes.split(" ").map((code) => [code, country] as const)));

/** The country an airport is in ("HND" → "JP"), or undefined when there's no such airport. City codes (TYO) aren't airports. */
export const countryOfAirport = (code: string): string | undefined => COUNTRY.get(code);
