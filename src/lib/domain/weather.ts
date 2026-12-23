/** Average daily low and high over a window, in °C. */
export interface Weather {
  low: number;
  high: number;
  /** "Late spring"; unset in the tropics, where the seasons aren't these. */
  season?: string;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** S$ per person that a window with the harshest weather costs, for someone who favours milder months. */
export const WEATHER_WEIGHT = 360;

/**
 * How hard the weather is on someone, 0 (mild) to 1. Heat counts from an average high of 27 °C or a night of 20 °C,
 * whichever is worse: warm nights are the sign of humid heat, and there's no humidity in the climate table.
 * Cold counts from an average low of 2 °C. Hand-set, like the season table (docs/ranking-algorithm.md §4).
 */
export function harshness(w: Weather): { heat: number; cold: number; total: number } {
  const heat = clamp01(Math.max((w.high - 27) / 8, (w.low - 20) / 8));
  const cold = clamp01((2 - w.low) / 10);
  return { heat, cold, total: Math.max(heat, cold) };
}

export type WeatherFeel = "easy" | "warm" | "hot" | "cold" | "freezing";
export function weatherFeel(w: Weather): WeatherFeel {
  const { heat, cold } = harshness(w);
  if (heat < 0.2 && cold < 0.2) return "easy";
  if (heat >= cold) return heat < 0.45 ? "warm" : "hot";
  return cold < 0.45 ? "cold" : "freezing";
}
