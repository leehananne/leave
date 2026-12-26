import { describe, expect, it } from "vitest";
import { statusFor } from "./settings-status";

describe("whose settings are loaded", () => {
  it("is still loading just after signing in, until that person's settings arrive", () => {
    expect(statusFor("ready", "me", null)).toBe("loading");
    expect(statusFor("ready", "me", "someone-else")).toBe("loading");
    expect(statusFor("ready", "me", "me")).toBe("ready");
  });

  it("leaves signed out, sample mode and errors as they are", () => {
    expect(statusFor("ready", null, null)).toBe("ready");
    expect(statusFor("error", "me", null)).toBe("error");
  });
});
