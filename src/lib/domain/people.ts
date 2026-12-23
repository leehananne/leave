import { HUES, type Hue } from "./hue";

/** Someone the person travels with, or the person themselves (`isMe`). An age group, never a birthday (D-020). */
export interface Person {
  id: string;
  isMe: boolean;
  name?: string;
  ageGroup: AgeGroup;
  /** Baby: sits on a lap rather than in a seat of their own. */
  onLap: boolean;
  /** Very hot, humid or freezing dates rank lower. */
  mildMonths: boolean;
  /** Stops and long flights count for more. */
  easyJourneys: boolean;
  /** Child or teen: only dates that miss no school. */
  schoolHolidays: boolean;
  picture: Picture;
}

/** Google Flights' passenger types with adults split three ways, since what they'd rather avoid differs. */
export const AGE_GROUPS = ["baby", "child", "teen", "adult", "senior"] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];
export type Preference = "onLap" | "mildMonths" | "easyJourneys" | "schoolHolidays";

export const AGE_GROUP: Record<AgeGroup, { label: string; ages: string; fare: string; defaults: Partial<Record<Preference, boolean>> }> = {
  baby: { label: "Baby", ages: "0–1", fare: "Priced as an infant.", defaults: { onLap: true, easyJourneys: true } },
  child: { label: "Child", ages: "2–11", fare: "Priced as a child, with their own seat.", defaults: { schoolHolidays: true, easyJourneys: false } },
  teen: { label: "Teen", ages: "12–17", fare: "Pays an adult fare.", defaults: { schoolHolidays: true } },
  adult: { label: "Adult", ages: "18–59", fare: "Pays an adult fare.", defaults: { mildMonths: false, easyJourneys: false } },
  senior: { label: "Senior", ages: "60+", fare: "Pays an adult fare.", defaults: { mildMonths: true, easyJourneys: true } },
};

export const PREFERENCE: Record<Preference, { label: string; note: string }> = {
  onLap: { label: "Sits on a lap", note: "Turn off to pay for their own seat." },
  schoolHolidays: { label: "School holidays only", note: "Uses the Singapore school calendar." },
  mildMonths: { label: "Favour milder months", note: "Very hot, humid or freezing dates rank lower." },
  easyJourneys: { label: "Favour easier journeys", note: "Stops and long flights count for more." },
};

const PREFERENCES = Object.keys(PREFERENCE) as Preference[];

/** The preferences offered to an age group, in the order they're shown. */
export const preferencesFor = (g: AgeGroup): Preference[] => PREFERENCES.filter((p) => p in AGE_GROUP[g].defaults);

export const defaultPreferences = (g: AgeGroup): Record<Preference, boolean> =>
  Object.fromEntries(PREFERENCES.map((p) => [p, AGE_GROUP[g].defaults[p] ?? false])) as Record<Preference, boolean>;

/** A preference counts only for the age groups it's offered to: a child who becomes an adult keeps no school calendar. */
export const wants = (p: Person, pref: Preference): boolean => p[pref] && pref in AGE_GROUP[p.ageGroup].defaults;

/* ---------- Pictures: a letter or a doodle, stored as the choices made ---------- */

export const HAIRS = ["none", "short", "curly", "bob", "long", "bun", "cap", "scarf"] as const;
export type Hair = (typeof HAIRS)[number];
export const EXTRAS = ["glasses", "beard", "earrings", "freckles"] as const;
export type Extra = (typeof EXTRAS)[number];

export interface Picture {
  style: "letter" | "doodle";
  hue: Hue;
  hair: Hair;
  extras: Extra[];
}

/** Picks a hue nobody has yet, so a row of letters stays easy to tell apart. */
export function nextHue(taken: Hue[]): Hue {
  const order: Hue[] = ["tomato", "sky", "olive", "mustard", "red", "stone"];
  return order.find((h) => !taken.includes(h)) ?? order[taken.length % order.length];
}

export const letterPicture = (hue: Hue): Picture => ({ style: "letter", hue, hair: "short", extras: [] });

/** A stored picture, with anything missing or unknown replaced by a plain choice. */
export function toPicture(raw: unknown, fallback: Hue = "stone"): Picture {
  const p = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Picture, unknown>>;
  return {
    style: p.style === "doodle" ? "doodle" : "letter",
    hue: HUES.includes(p.hue as Hue) ? (p.hue as Hue) : fallback,
    hair: HAIRS.includes(p.hair as Hair) ? (p.hair as Hair) : "short",
    extras: Array.isArray(p.extras) ? EXTRAS.filter((e) => (p.extras as unknown[]).includes(e)) : [],
  };
}

/* ---------- Names ---------- */

/** What to call them: their name, "You", or their age group when no name was given. */
export const personName = (p: Pick<Person, "isMe" | "name" | "ageGroup">): string => (p.isMe ? "You" : p.name || AGE_GROUP[p.ageGroup].label);

/** "Mum", "Mum and Dad", "Mum, Dad and Kai". */
export function nameList(people: Pick<Person, "isMe" | "name" | "ageGroup">[]): string {
  const names = people.map(personName);
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
