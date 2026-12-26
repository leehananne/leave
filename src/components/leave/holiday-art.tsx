import type { ReactNode } from "react";
import type { HolidayArtName } from "@/lib/data/holiday-days";

/*
 * Holiday stickers (D-036): small drawings for the calendar, original to this app. A 48-unit grid, one ink outline and flat
 * fills, simple enough to read at 20px. Like the stamps, they're objects: the same in dark mode, where a pale edge sets them off (app.css).
 */
const RED = "#d8452e", PINK = "#f3a3a0", ORANGE = "#f08a2c", YELLOW = "#f2c24b", GREEN = "#6f8f3c", LEAF = "#a9bf6a", SKY = "#9cc6e6", SKIN = "#e7ad7f", BROWN = "#a9663a", CREAM = "#fff6e3";

const ART: Record<HolidayArtName, ReactNode> = {
  fireworks: (
    <>
      <g stroke={RED} strokeWidth="4"><path d="M20 3v8M20 25v8M5 18h8M27 18h8M9.5 7.5l5.5 5.5M25 23l5.5 5.5M30.5 7.5L25 13M15 23l-5.5 5.5" /></g>
      <g stroke={ORANGE} strokeWidth="3.5"><path d="M37 27v5M37 40v5M28 36h5M41 36h5M31 30l3 3M40 39l3 3M43 30l-3 3M34 39l-3 3" /></g>
      <circle cx="20" cy="18" r="2.5" fill={YELLOW} stroke="none" /><circle cx="37" cy="36" r="2" fill={YELLOW} stroke="none" />
    </>
  ),
  oranges: (
    <>
      <circle cx="33" cy="30" r="13" fill={ORANGE} /><circle cx="16" cy="32" r="13" fill={ORANGE} />
      <path d="M33 17c1-6 6-10 12-9 0 6-5 10-12 9zM16 19C14 12 8 9 3 11c1 6 6 9 13 8z" fill={GREEN} />
      <path d="M8 31c1-3 3-5 6-6" stroke={CREAM} />
    </>
  ),
  firecrackers: (
    <>
      <path d="M24 2v36" />
      <g fill={RED}>
        <path d="M22 8l-13 6 3 7 11-5zM26 8l13 6-3 7-11-5zM22 18L9 24l3 7 11-5zM26 18l13 6-3 7-11-5zM22 28L9 34l3 7 11-5zM26 28l13 6-3 7-11-5z" />
      </g>
      <path d="M12.5 13l2.6 6M35.5 13l-2.6 6M12.5 23l2.6 6M35.5 23l-2.6 6M12.5 33l2.6 6M35.5 33l-2.6 6" stroke={YELLOW} />
      <circle cx="24" cy="6" r="4" fill={YELLOW} /><path d="M24 38v8M20 40l-2 5M28 40l2 5" stroke={ORANGE} strokeWidth="3" />
    </>
  ),
  "ang-bao": (
    <>
      <rect x="10" y="4" width="28" height="40" rx="4" fill={RED} /><path d="M10 13c8 8 20 8 28 0" /><circle cx="24" cy="26" r="7" fill={YELLOW} /><path d="M24 22.5v7M20.5 26h7" strokeWidth="2" />
    </>
  ),
  ketupat: (
    <>
      <path d="M24 9V2M24 38c-3 2-5 5-5 8M24 38c3 2 5 5 5 8" stroke={GREEN} strokeWidth="3.5" />
      <path d="M24 6l17 17-17 17L7 23z" fill={LEAF} /><path d="M18.3 11.7l17 17M12.7 17.3l17 17M29.7 11.7l-17 17M35.3 17.3l-17 17" stroke={GREEN} />
      <path d="M24 6l17 17-17 17L7 23z" />
    </>
  ),
  bun: (
    <>
      <path d="M4 31C4 17 12 9 24 9s20 8 20 22c0 5-3 8-8 8H12c-5 0-8-3-8-8z" fill={BROWN} />
      <path d="M24 10v28M6 25c11 4 25 4 36 0" stroke={CREAM} strokeWidth="5" />
      <path d="M4 31C4 17 12 9 24 9s20 8 20 22c0 5-3 8-8 8H12c-5 0-8-3-8-8z" />
    </>
  ),
  biceps: (
    <>
      <path d="M13 43C6 41 3 35 5 27l6-16c-1-4 2-7 6-7h6c4 0 5 3 5 5 0 4-3 6-7 6l-2 9c5-6 13-7 18-3 6 4 7 12 3 17-5 6-17 7-27 5z" fill={SKIN} />
      <path d="M17 9h6M19 24c-1 3-1 5 1 7M31 28c2 0 4 1 5 3" />
    </>
  ),
  sheep: (
    <>
      <path d="M17 36v8M31 36v8" strokeWidth="3.5" />
      <path d="M13 37c-5 0-8-4-7-8-4-3-3-9 2-10 0-5 5-8 9-6 3-4 9-4 12 0 5-2 10 2 9 7 5 2 5 8 1 10 1 5-4 8-8 7-4 3-14 3-18 0z" fill={CREAM} />
      <path d="M26 20c0-3 3-4 7-4s8 1 8 4c0 7-3 12-7.5 12S26 27 26 20z" fill={BROWN} /><path d="M26 19c-3-1-5 0-6 2 2 2 4 2 6 1M41 19c2-1 4 0 5 2-2 2-3 2-5 1" fill={BROWN} />
      <circle cx="31" cy="22" r="1" /><circle cx="36" cy="22" r="1" />
    </>
  ),
  lotus: (
    <>
      <path d="M24 38C12 40 4 34 2 24c6-1 11 1 14 5M24 38c12 2 20-4 22-14-6-1-11 1-14 5" fill={PINK} />
      <path d="M24 38C14 35 9 26 11 15c7 2 11 7 13 13M24 38c10-3 15-12 13-23-7 2-11 7-13 13" fill={PINK} />
      <path d="M24 38c-8-8-8-20 0-31 8 11 8 23 0 31z" fill={CREAM} /><path d="M10 43h28" stroke={GREEN} strokeWidth="3.5" />
    </>
  ),
  parachute: (
    <>
      <path d="M4 22C4 11 12 3 24 3s20 8 20 19c-3-3-8-3-10 0-3-3-7-3-10 0-3-3-7-3-10 0-2-3-7-3-10 0z" fill={RED} />
      <path d="M14 22c0-9 4-16 10-19 6 3 10 10 10 19-3-3-7-3-10 0-3-3-7-3-10 0z" fill={CREAM} />
      <path d="M4 22l18 13M44 22L26 35M14 22l9 13M34 22l-9 13" strokeWidth="1.8" /><circle cx="24" cy="35" r="3.5" fill={RED} /><path d="M24 38v4M24 42l-4 4M24 42l4 4M24 40l-6-1M24 40l6-1" />
    </>
  ),
  lamp: (
    <>
      <path d="M24 3c6 7 8 11 8 15a8 8 0 0 1-16 0c0-4 2-8 8-15z" fill={ORANGE} /><path d="M24 13c3 3 3.5 5 3.5 7a3.5 3.5 0 0 1-7 0c0-2 .5-4 3.5-7z" fill={YELLOW} stroke="none" />
      <path d="M2 27c7 2 13 3 22 3s15-1 22-3c-1 10-9 17-22 17S3 37 2 27z" fill={RED} /><path d="M12 36h.1M20 38h.1M28 38h.1M36 36h.1" stroke={YELLOW} strokeWidth="4" />
    </>
  ),
  tree: (
    <>
      <path d="M20 38h8v8h-8z" fill={BROWN} />
      <path d="M24 7l10 12h-5l9 10h-5l9 10H6l9-10h-5l9-10h-5z" fill={GREEN} />
      <path d="M24 1l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5z" fill={YELLOW} strokeWidth="1.8" />
      <g strokeWidth="1.5"><circle cx="21" cy="22" r="2.5" fill={RED} /><circle cx="29" cy="29" r="2.5" fill={YELLOW} /><circle cx="18" cy="34" r="2.5" fill={SKY} /></g>
    </>
  ),
  bunting: (
    <>
      <path d="M4 14l5 17 8-13z" fill={RED} /><path d="M17 18l7 17 7-17z" fill={YELLOW} /><path d="M31 18l8 13 5-17z" fill={SKY} /><path d="M2 12c12 8 32 8 44 0" />
    </>
  ),
};

/** A holiday's drawing. Decoration: the holiday's name is always in the text beside it. */
export function HolidayArt({ name, size = 20, className }: { name: HolidayArtName; size?: number; className?: string }) {
  return (
    <svg className={`lv-hol${className ? ` ${className}` : ""}`} width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ART[name]}
    </svg>
  );
}

/** Two dancers under one lion, running right and facing you. */
export function LionDance({ className }: { className?: string }) {
  return (
    <svg className={`lv-hol lv-lion${className ? ` ${className}` : ""}`} viewBox="0 0 84 52" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 24C1 22 0 13 4 8c2 5 6 7 10 9" fill={CREAM} />
      <g className="lv-lion__legs"><path d="M14 36l-3 12h7l2-11zM25 37l2 11h7l-3-12z" fill={ORANGE} /></g>
      <g className="lv-lion__legs lv-lion__legs--front"><path d="M50 40l-2 9h7l1-9zM62 40l1 9h7l-2-9z" fill={ORANGE} /></g>
      <path d="M6 34C5 20 14 13 27 14c7 1 12 1 18 0v24c-2 3-5 3-7 0-2 3-6 3-8 0-2 3-6 3-8 0-2 3-6 3-8 0-3 2-7 1-8-4z" fill={RED} />
      <path d="M7 27c3 3 6 3 8 0 2 3 6 3 8 0 2 3 6 3 8 0 2 3 6 3 8 0" stroke={YELLOW} strokeWidth="3.5" />
      <path d="M13 19c2 2 5 2 7 0 2 2 6 2 8 0 2 2 5 2 7 0" stroke={CREAM} strokeWidth="3" />
      <g className="lv-lion__head">
        <path d="M42 14c-5-1-7-6-5-10 5 0 9 3 9 8zM76 14c5-1 7-6 5-10-5 0-9 3-9 8z" fill={YELLOW} />
        <path d="M39 25C38 13 46 7 59 7s21 6 20 18c0 11-8 18-20 18s-20-7-20-18z" fill={RED} />
        <path d="M55 8c-1-4 1-7 4-7s5 3 4 7c-2 2-6 2-8 0z" fill={YELLOW} />
        <path d="M42 17c2-4 6-5 9-3 2-3 6-4 8-1 2-3 6-2 8 1 3-2 7-1 9 3-3 3-6 3-9 1-2 2-6 2-8 0-2 2-6 2-8 0-3 2-6 2-9-1z" fill={CREAM} />
        <circle cx="50" cy="23" r="5" fill={CREAM} /><circle cx="68" cy="23" r="5" fill={CREAM} />
        <circle cx="51" cy="23.5" r="2" fill="currentColor" /><circle cx="69" cy="23.5" r="2" fill="currentColor" />
        <path d="M44 32c9 4 21 4 30 0-1 7-7 11-15 11s-14-4-15-11z" fill={CREAM} />
        <path d="M49 35c6 2 14 2 20 0-2 4-5 5-10 5s-8-1-10-5z" fill="currentColor" stroke="none" />
        <ellipse cx="59" cy="29" rx="4" ry="3" fill={YELLOW} />
        <path d="M53 43c0 3 1 5 3 7 1-2 2-2 3-1 1-1 2-1 3 1 2-2 3-4 3-7" fill={CREAM} />
      </g>
    </svg>
  );
}
