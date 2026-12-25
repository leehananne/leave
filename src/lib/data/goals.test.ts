import { describe, expect, it } from "vitest";
import { goalsOf } from "./goals";
import { goalsLabel } from "./repo";

describe("goalsOf", () => {
  it("puts the main goal first, each once, three at most", () => {
    expect(goalsOf({ activity: "food" })).toEqual(["food"]);
    expect(goalsOf({ activity: "food", alsoFor: ["foliage", "food"] })).toEqual(["food", "foliage"]);
    expect(goalsOf({ activity: "food", alsoFor: ["foliage", "beach", "city"] })).toEqual(["food", "foliage", "beach"]);
  });

  it("reads as a list", () => {
    expect(goalsLabel({ activity: "food" })).toBe("Food");
    expect(goalsLabel({ activity: "foliage", alsoFor: ["food"] })).toBe("Foliage and food");
    expect(goalsLabel({ activity: "foliage", alsoFor: ["food", "hiking"] })).toBe("Foliage, food and hiking");
  });
});
