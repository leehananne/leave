/** Stamp hue from an ISO 3166 alpha-2 code: (charCode[0] + charCode[1]) mod 6 (DestinationStamp README). */
export const HUES = ["red", "tomato", "mustard", "olive", "sky", "stone"] as const;
export type Hue = (typeof HUES)[number];

export function hueFor(countryCode: string): Hue {
  const c = countryCode.toUpperCase();
  return HUES[(c.charCodeAt(0) + c.charCodeAt(1)) % 6];
}
