import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AIRLINE_REGIONS, AIRLINES, ALLIANCES } from "./airlines";

describe("the airlines to pick from", () => {
  it("each have a logo, including the merged ones", () => {
    for (const code of Object.keys(AIRLINES)) expect(existsSync(`public/airlines/${code}.png`), code).toBe(true);
  });

  it("are listed once, with something in every alliance", () => {
    const all = AIRLINE_REGIONS.flatMap((r) => r.airlines);
    expect(new Set(all.map((a) => a.code)).size).toBe(all.length);
    for (const name of ALLIANCES) expect(all.some((a) => a.alliance === name)).toBe(true);
  });
});
