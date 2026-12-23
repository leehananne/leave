import { describe, expect, it } from "vitest";
import { countryOfAirport } from "./airports";
import { mainAirport, METROS, searchPoints } from "./metros";

describe("metros", () => {
  it("only lists airports with scheduled flights, in the right country", () => {
    for (const m of METROS) for (const c of m.codes) expect(`${c} ${countryOfAirport(c)}`).toBe(`${c} ${m.countryCode}`);
  });

  it("searches a whole city once, and anything less airport by airport", () => {
    expect(searchPoints(["HND", "NRT", "KIX"]).map((p) => p.id)).toEqual(["/m/07dfk", "KIX"]);
    expect(searchPoints(["LHR", "LGW"]).map((p) => p.id)).toEqual(["LHR", "LGW"]);
    expect(searchPoints(["KUL", "SZB"]).map((p) => p.id)).toEqual(["KUL", "SZB"]); // no ID for Kuala Lumpur
    expect(mainAirport("/m/04jpl")).toBe("LHR");
    expect(mainAirport("KIX")).toBe("KIX");
  });
});
