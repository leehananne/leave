import { describe, expect, it } from "vitest";
import { weatherFor } from "@/lib/data/climate";
import {
  defaultPreferences, harshness, isSchoolDay, letterPicture, missesNoSchool, nameList, nextHue, partyOf, partyProblem,
  preferencesFor, seatsFor, toPicture, vacationsOf, wants, weatherFeel, windowsFor, type AgeGroup, type Person,
} from ".";

const person = (ageGroup: AgeGroup, over: Partial<Person> = {}): Person =>
  ({ id: ageGroup, isMe: false, name: ageGroup, ageGroup, ...defaultPreferences(ageGroup), picture: letterPicture("sky"), ...over });

describe("seats", () => {
  it("counts the person plus everyone else in Google's passenger types", () => {
    expect(seatsFor([])).toEqual({ adults: 1, children: 0, infantsSeat: 0, infantsLap: 0 });
    expect(seatsFor([person("senior"), person("teen"), person("child"), person("baby"), person("baby", { onLap: false })]))
      .toEqual({ adults: 3, children: 1, infantsSeat: 1, infantsLap: 1 });
    expect(seatsFor([person("adult", { isMe: true })]).adults).toBe(1);
  });

  it("knows what one booking can't hold", () => {
    const babies = (n: number) => Array.from({ length: n }, () => person("baby"));
    expect(partyProblem(seatsFor(Array.from({ length: 8 }, () => person("adult"))))).toBeUndefined();
    expect(partyProblem(seatsFor(Array.from({ length: 10 }, () => person("adult"))))).toContain("Leave 2 out");
    expect(partyProblem(seatsFor(babies(1)))).toBeUndefined();
    expect(partyProblem(seatsFor(babies(2)))).toContain("own adult");
  });
});

describe("preferences", () => {
  it("only count for the age groups they're offered to", () => {
    expect(preferencesFor("senior")).toEqual(["mildMonths", "easyJourneys"]);
    expect(wants(person("child"), "schoolHolidays")).toBe(true);
    expect(wants(person("adult", { schoolHolidays: true }), "schoolHolidays")).toBe(false);
  });

  it("reach the ranking for who's going, and the weather can be switched off per trip", () => {
    const people = [person("senior"), person("adult")];
    const trip = { people: ["senior", "adult"], seats: seatsFor(people) };
    const names = (ps: Person[]) => ps.map((p) => p.id);
    const party = partyOf(trip, people);
    expect([party.size, names(party.mild), names(party.easy)]).toEqual([3, ["senior"], ["senior"]]);
    const off = partyOf({ ...trip, mildMonths: false }, people);
    expect([names(off.mild), names(off.easy)]).toEqual([[], ["senior"]]);
    expect(partyOf({}, people)).toEqual({ size: 1, mild: [], easy: [] });
  });
});

describe("school calendar", () => {
  it("knows school days from vacations, public holidays and school-only days off", () => {
    expect(isSchoolDay("2027-04-14")).toBe(true);
    expect(["2027-06-01", "2027-04-17", "2027-07-05", "2027-09-03"].some(isSchoolDay)).toBe(false);
  });

  it("allows a window only when it misses no school", () => {
    expect(missesNoSchool({ depart: "2027-05-29", ret: "2027-06-27" })).toBe(true);
    expect(missesNoSchool({ depart: "2027-05-29", ret: "2027-06-28" })).toBe(false);
    // Good Friday to Sunday.
    expect(missesNoSchool({ depart: "2027-03-26", ret: "2027-03-28" })).toBe(true);
    // Past what MOE has published, nobody can say.
    expect(missesNoSchool({ depart: "2027-12-30", ret: "2028-01-02" })).toBe(false);
  });

  it("filters a trip's windows and names the vacations", () => {
    const search = { earliest: "2027-05-01", latest: "2027-09-30", lengths: [6] };
    const ws = windowsFor({ ...search, schoolHolidays: true });
    expect(ws.length).toBeLessThan(windowsFor(search).length);
    expect(vacationsOf(ws)).toEqual(["June", "September"]);
  });
});

describe("weather", () => {
  it("scores heat and cold, whichever is worse", () => {
    expect(harshness({ low: 14, high: 22 }).total).toBe(0);
    expect(weatherFeel({ low: 14, high: 22 })).toBe("easy");
    expect(weatherFeel({ low: 25, high: 33 })).toBe("hot");
    expect(weatherFeel({ low: -9, high: -1 })).toBe("freezing");
    expect(harshness({ low: 40, high: 50 }).total).toBe(1);
  });

  it("reads the climate table: Tokyo is hot in August and easy in May", () => {
    expect(weatherFeel(weatherFor(["HND"], "2027-08-02", "2027-08-08")!)).toBe("hot");
    const may = weatherFor(["HND"], "2027-05-10", "2027-05-16")!;
    expect([weatherFeel(may), may.season]).toEqual(["easy", "Late spring"]);
    expect(weatherFor(["XXX"], "2027-05-10", "2027-05-16")).toBeUndefined();
  });

  it("turns the seasons round in the south, and has none in the tropics", () => {
    expect(weatherFor(["MEL"], "2027-07-10", "2027-07-16")?.season).toBe("Mid-winter");
    expect(weatherFor(["DPS"], "2027-07-10", "2027-07-16")?.season).toBeUndefined();
  });
});

describe("pictures and names", () => {
  it("replaces anything it doesn't know in a stored picture", () => {
    expect(toPicture({ style: "doodle", hue: "neon", hair: "mohawk", extras: ["glasses", "hat"] }, "olive"))
      .toEqual({ style: "doodle", hue: "olive", hair: "short", extras: ["glasses"] });
    expect(toPicture(null).style).toBe("letter");
  });

  it("gives everyone their own hue while there are some left", () => {
    expect(nextHue([])).not.toBe(nextHue([nextHue([])]));
  });

  it("lists names, falling back to the age group", () => {
    expect(nameList([person("senior", { name: "Mum" }), person("senior", { name: "Dad" }), person("baby", { name: undefined })])).toBe("Mum, Dad and Baby");
  });
});
