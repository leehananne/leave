import { describe, expect, it } from "vitest";
import { keyboardHeight } from "./keyboard";

describe("keyboardHeight", () => {
  it("is what the keyboard covers", () => {
    expect(keyboardHeight(800, { height: 460, scale: 1 })).toBe(340);
  });
  it("ignores browser bars", () => {
    expect(keyboardHeight(800, { height: 740, scale: 1 })).toBe(0);
    expect(keyboardHeight(740, { height: 800, scale: 1 })).toBe(0);
  });
  it("ignores pinch zoom, and still sees the keyboard through it", () => {
    expect(keyboardHeight(800, { height: 400, scale: 2 })).toBe(0);
    expect(keyboardHeight(800, { height: 230, scale: 2 })).toBe(340);
  });
});
