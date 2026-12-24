import { describe, expect, it } from "vitest";
import { stampName } from "./stamp-name";

describe("a name on a stamp", () => {
  it("leaves short names alone", () => {
    expect(stampName("Japan")).toMatchObject({ lines: ["Japan"], spacing: 0.14 });
    expect(stampName("Hong Kong").lines).toEqual(["Hong", "Kong"]);
  });

  it("makes room for long words", () => {
    const { lines, em, spacing } = stampName("Vancouver");
    expect(lines).toEqual(["Vancouver"]);
    expect(em).toBeGreaterThan(stampName("Japan").em);
    expect(spacing).toBeLessThan(0.14);
  });

  it("breaks long names where they print biggest, on 3 lines at most", () => {
    expect(stampName("United Kingdom").lines).toEqual(["United", "Kingdom"]);
    expect(stampName("Saint Vincent and the Grenadines").lines).toHaveLength(3);
    expect(stampName("Ho Chi Minh City").lines.join(" ")).toBe("Ho Chi Minh City");
    expect(stampName("Petropavlovsk-Kamchatsky").lines).toEqual(["Petropavlovsk-", "Kamchatsky"]);
  });
});
