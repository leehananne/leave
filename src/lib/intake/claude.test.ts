import { describe, expect, it } from "vitest";
import { costOf } from "./claude";

describe("costOf", () => {
  it("adds up new, cached and written input, and output, each at its own price", () => {
    const M = 1_000_000;
    expect(costOf({ input_tokens: M, cache_creation_input_tokens: M, cache_read_input_tokens: M, output_tokens: M })).toBeCloseTo(14.6);
    expect(costOf({ input_tokens: 1000, cache_creation_input_tokens: null, cache_read_input_tokens: null, output_tokens: 200 })).toBeCloseTo(0.004);
  });
});
