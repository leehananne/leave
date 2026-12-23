import type { SupabaseClient } from "@supabase/supabase-js";
import { AGE_GROUPS, toPicture, type AgeGroup, type Person } from "@/lib/domain";

/** Saved people ↔ the `people` table (migration 0007). */
export interface PersonRow {
  id: string;
  is_me: boolean;
  name: string | null;
  age_group: string;
  on_lap: boolean;
  mild_months: boolean;
  easy_journeys: boolean;
  school_holidays: boolean;
  picture: unknown;
}

export const PERSON_COLUMNS = "id, is_me, name, age_group, on_lap, mild_months, easy_journeys, school_holidays, picture";

export type PersonInput = Omit<Person, "id" | "isMe">;

/** What the app writes. The owner comes from the session (column default auth.uid()), never from the client. */
export function toPersonRow(p: PersonInput) {
  return {
    name: p.name?.trim() || null,
    age_group: p.ageGroup,
    on_lap: p.onLap,
    mild_months: p.mildMonths,
    easy_journeys: p.easyJourneys,
    school_holidays: p.schoolHolidays,
    picture: p.picture,
  };
}

export function fromPersonRow(r: PersonRow): Person {
  return {
    id: r.id,
    isMe: r.is_me,
    name: r.name ?? undefined,
    ageGroup: AGE_GROUPS.includes(r.age_group as AgeGroup) ? (r.age_group as AgeGroup) : "adult",
    onLap: r.on_lap,
    mildMonths: r.mild_months,
    easyJourneys: r.easy_journeys,
    schoolHolidays: r.school_holidays,
    picture: toPicture(r.picture),
  };
}

/** The person's saved people, oldest first. In the browser, row-level security picks them; with the secret key, pass the owner. */
export async function fetchPeople(sb: SupabaseClient, owner?: string): Promise<Person[]> {
  let q = sb.from("people").select(PERSON_COLUMNS);
  if (owner) q = q.eq("owner", owner);
  const { data, error } = await q.order("created_at").order("id").returns<PersonRow[]>();
  if (error) throw error;
  return (data ?? []).map(fromPersonRow);
}
