import type { Activity, Trip } from "./types";

/** What a trip can be for, in the order the form shows them. */
export const ACTIVITIES: Activity[] = ["foliage", "skiing", "beach", "food", "city", "hiking"];

/** Goals per trip at most (D-030). With more, every month looks equally good. */
export const MAX_GOALS = 3;

/** Everything a trip is for: the main goal first, which gives it its stamp, then the others. */
export const goalsOf = ({ activity, alsoFor = [] }: Pick<Trip, "activity" | "alsoFor">): Activity[] =>
  [...new Set([activity, ...alsoFor])].slice(0, MAX_GOALS);
