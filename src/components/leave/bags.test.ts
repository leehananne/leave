import { describe, expect, it } from "vitest";
import type { Segment } from "@/lib/domain";
import { bagAirlines } from "./bags";

const flights = (...codes: string[]) => codes.map((c) => ({ marketing: c, operating: c }) as Segment);

describe("which airlines the Bags extra note names", () => {
  it("names only the low-cost ones on a mixed journey, once each", () => {
    expect(bagAirlines({ bagsExtra: true, carrier: "SQ", segments: flights("SQ", "TR", "TR") })).toEqual(["Scoot"]);
  });
  it("falls back to the airline when no flights are saved", () => {
    expect(bagAirlines({ bagsExtra: true, carrier: "MM" })).toEqual(["Peach"]);
  });
  it("names none for a full-service fare", () => {
    expect(bagAirlines({ carrier: "NH", segments: flights("NH") })).toEqual([]);
  });
});
