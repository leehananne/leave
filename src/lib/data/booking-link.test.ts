import { describe, expect, it } from "vitest";
import { googleFlightsLink, whoFlies } from "./booking-link";

const seats = { adults: 3, children: 1, infantsSeat: 0, infantsLap: 0 };
const w = { depart: "2027-11-26", ret: "2027-12-02" };
const asked = (url: string) => new URL(url).searchParams.get("q");

describe("the Google Flights link", () => {
  it("goes to the airport the window's flight lands at, not the trip's first", () => {
    const segments = [{ from: "SIN", to: "KIX", marketing: "SQ", operating: "SQ", departs: "2027-11-26T01:00", arrives: "2027-11-26T08:00" }];
    expect(asked(googleFlightsLink({ airports: ["HND", "NRT", "KIX"] }, { ...w, segments }))).toBe("Flights from SIN to KIX on 2027-11-26 through 2027-12-02");
    expect(asked(googleFlightsLink({ airports: ["HND", "KIX"] }, w))).toContain("to HND on");
  });

  it("carries who's flying", () => {
    expect(whoFlies(seats)).toBe("3 adults and 1 child");
    expect(whoFlies({ adults: 2, children: 2, infantsSeat: 0, infantsLap: 1 })).toBe("2 adults, 2 children and 1 infant");
    expect(asked(googleFlightsLink({ airports: ["HND"], seats }, w))).toContain("for 3 adults and 1 child");
  });
});
