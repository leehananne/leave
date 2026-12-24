import { describe, expect, it } from "vitest";
import { CODE_LASTS_MS, parseCodeSent } from "./code-sent";

const at = 1_000_000;
const raw = JSON.stringify({ email: "a@b.co", at });

describe("where the sign-in code went", () => {
  it("is remembered while the code works", () => {
    expect(parseCodeSent(raw, at + 5000)).toEqual({ email: "a@b.co", at });
    expect(parseCodeSent(raw, at + CODE_LASTS_MS)).toBeNull();
  });

  it("is ignored when missing or damaged", () => {
    for (const bad of [null, "", "{", "null", "{}", '{"email":1,"at":2}']) expect(parseCodeSent(bad, at)).toBeNull();
  });
});
