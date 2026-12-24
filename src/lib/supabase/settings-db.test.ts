import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/domain";
import { fromRows, toPayload } from "./settings-db";

const FULL: Settings = {
  ...DEFAULT_SETTINGS,
  homeAirport: "SIN",
  leave: { yearStartMonth: 4, entitlement: 21, carryCap: 5, carryExpiry: "03-31", reserve: 2 },
  leaveYears: {
    "2026": { entitlement: 20, carriedIn: 3.5, taken: 6.5, asOf: "2026-12-01", adjustment: -1 },
    "2027": { taken: 0, adjustment: 0 },
  },
  allowlist: ["SQ", "NH"],
  lambda: 250,
  departurePolicy: "half",
  returnPolicy: "half",
  saturdayPolicy: "company",
  inLieu: { "2027-02-06": "2027-02-08" },
  extraDaysOff: [
    { id: "6f0c6c64-4b8e-4d5e-9d77-0d2f0b8f1a01", name: "Christmas Eve", kind: "fixed", date: "2026-12-24", portion: 0.5 },
    { id: "6f0c6c64-4b8e-4d5e-9d77-0d2f0b8f1a02", name: "Day in lieu", kind: "floating", year: 2027, days: 1 },
    { id: "6f0c6c64-4b8e-4d5e-9d77-0d2f0b8f1a03", name: "Birthday leave", kind: "special", date: "2028-03-14", days: 1, rule: "fortnight", yearly: true },
    { id: "6f0c6c64-4b8e-4d5e-9d77-0d2f0b8f1a04", name: "Wedding leave", kind: "special", date: "2028-05-20", days: 3, rule: "dates", from: "2028-05-01", to: "2028-08-31", yearly: false },
  ],
  userHolidays: [{ date: "2027-05-03", name: "Polling Day" }],
  theme: "dark",
};

describe("settings ↔ database rows", () => {
  it("round-trips every field", () => {
    const p = toPayload(FULL, "2026-12-08T09:00:00Z");
    const back = fromRows(p.settings, p.leave_years, p.extra_days_off, p.user_holidays);
    expect(back.settings).toEqual(FULL);
    expect(back.onboardedAt).toBe("2026-12-08T09:00:00Z");
  });

  it("keeps 'all carry over' (null) distinct from 'none' (0)", () => {
    const all = toPayload({ ...FULL, leave: { ...FULL.leave, carryCap: null } }, null);
    expect(all.settings.carry_cap).toBeNull();
    expect(fromRows(all.settings, [], [], []).settings.leave.carryCap).toBeNull();
    const none = toPayload({ ...FULL, leave: { ...FULL.leave, carryCap: 0 } }, null);
    expect(fromRows(none.settings, [], [], []).settings.leave.carryCap).toBe(0);
  });

  it("shapes extra days off to the table's check for each kind", () => {
    const [fixed, floating, special, dates] = toPayload(FULL, null).extra_days_off;
    expect(fixed).toMatchObject({ kind: "fixed", date: "2026-12-24", portion: 0.5, year: null, days: null });
    expect(floating).toMatchObject({ kind: "floating", date: null, portion: null, year: 2027, days: 1, rule: null, yearly: null });
    expect(special).toMatchObject({ kind: "special", date: "2028-03-14", days: 1, portion: null, year: null, rule: "fortnight", use_from: null, use_to: null, yearly: true });
    expect(dates).toMatchObject({ rule: "dates", use_from: "2028-05-01", use_to: "2028-08-31", yearly: false });
  });

  it("never saves what booked trips used", () => {
    expect(JSON.stringify(toPayload({ ...FULL, specialUsed: { x: 1 } }, null))).not.toMatch(/used/i);
  });

  it("coerces numeric columns that arrive as strings", () => {
    const p = toPayload(FULL, null);
    const asStrings = { ...p.settings, annual_leave: "21" as unknown as number, carry_cap: "5" as unknown as number };
    const years = p.leave_years.map((y) => ({ ...y, taken: String(y.taken) as unknown as number }));
    const back = fromRows(asStrings, years, [], []);
    expect(back.settings.leave.entitlement).toBe(21);
    expect(back.settings.leave.carryCap).toBe(5);
    expect(back.settings.leaveYears["2026"].taken).toBe(6.5);
  });

  it("leaves optional leave-year fields out when they're null", () => {
    const p = toPayload(FULL, null);
    expect(fromRows(p.settings, p.leave_years, [], []).settings.leaveYears["2027"]).toEqual({ taken: 0, adjustment: 0 });
  });
});
