import { describe, expect, it } from "vitest";
import { waits, widenedNote } from "./journey";

const seg = (from: string, to: string, departs: string, arrives: string) => ({ from, to, departs, arrives, marketing: "BA", operating: "BA" });

describe("journey", () => {
  it("counts the waits between flights, over midnight and between airports", () => {
    expect(waits([
      seg("SIN", "LHR", "2027-02-06T23:05", "2027-02-07T05:15"),
      seg("LGW", "BGI", "2027-02-07T11:20", "2027-02-07T16:00"),
      seg("BGI", "UVF", "2027-02-08T00:30", "2027-02-08T01:15"),
    ])).toEqual([{ minutes: 365, from: "LHR", to: "LGW" }, { minutes: 510, from: "BGI", to: "BGI" }]);
    expect(waits([seg("SIN", "NRT", "2027-02-06 08:00", "2027-02-06 15:30")])).toEqual([]);
  });

  it("says why there are more stops than asked for", () => {
    expect(widenedNote(1, 2)).toBe("Nothing with 1 stop on your airlines, so these have 2.");
    expect(widenedNote(0, 1)).toBe("Nothing direct on your airlines, so these have 1 stop.");
    expect(widenedNote(0, 2)).toBe("Nothing direct on your airlines, so these have up to 2 stops.");
  });
});
