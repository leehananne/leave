import { describe, expect, it } from "vitest";
import { SG_HOLIDAYS } from "@/lib/domain";
import { holidayDays } from "./holiday-days";

describe("holidays on the calendar", () => {
  const days = holidayDays();

  it("gives each day of Chinese New Year its own drawing, the Monday off included", () => {
    const cny = ["2027-02-06", "2027-02-07", "2027-02-08"].map((d) => days.get(d)!);
    expect(cny.map((d) => d.art)).toEqual(["oranges", "firecrackers", "ang-bao"]);
    expect(cny.map((d) => [d.index, d.of, d.inLieu])).toEqual([[0, 3, false], [1, 3, false], [2, 3, true]]);
    expect(cny.map((d) => d.label)).toEqual(["Chinese New Year, day 1", "Chinese New Year, day 2", "Chinese New Year, day in lieu"]);
    expect(days.get("2026-02-18")).toMatchObject({ art: "firecrackers", of: 2 });
  });

  it("has a drawing of its own for every gazetted holiday", () => {
    for (const h of SG_HOLIDAYS) expect(days.get(h.date)!.art, h.name).not.toBe("bunting");
    const first = new Map([...days.values()].filter((d) => d.index === 0).map((d) => [d.name, d.art]));
    expect(new Set(first.values()).size).toBe(first.size);
  });

  it("marks a Sunday holiday and its Monday off", () => {
    expect(days.get("2026-08-09")).toMatchObject({ name: "National Day", label: "National Day", inLieu: false });
    expect(days.get("2026-08-10")).toMatchObject({ name: "National Day", inLieu: true });
  });

  it("puts up bunting for a holiday the person added", () => {
    expect(holidayDays([{ date: "2027-06-04", name: "Polling Day", observed: "2027-06-04", source: "user" }]).get("2027-06-04")?.art).toBe("bunting");
  });
});
