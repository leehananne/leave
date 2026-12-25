import { describe, expect, it } from "vitest";
import { CODE_LASTS_MS, parseCodeLink, parseCodeSent } from "./code-sent";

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

describe("the button in the email", () => {
  it("brings the code and the address", () => {
    expect(parseCodeLink("#otp=482913&email=a%2Bb%40c.co")).toEqual({ email: "a+b@c.co", code: "482913" });
    expect(parseCodeLink("#otp=482913&email=a+b@c.co")).toEqual({ email: "a+b@c.co", code: "482913" });
  });

  it("is ignored when something's missing", () => {
    for (const bad of ["", "#", "#otp=482913", "#email=a@b.co", "#otp=12&email=a@b.co", "#otp=abcdef&email=a@b.co", "#code=482913&email=a@b.co"]) expect(parseCodeLink(bad)).toBeNull();
  });
});
