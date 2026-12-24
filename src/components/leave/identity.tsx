import type { CSSProperties } from "react";
import type { Hue } from "@/lib/domain";
import { Icon } from "@/components/ui/Icon";
import { stampName } from "@/lib/stamp-name";

/**
 * Destination stamp: perforated frame, local-script name, activity motif, country name, airport codes.
 * Sizes follow the design system (sm 56×68, default 104×124, lg 148×176); `style` lets a screen
 * set the exact frame the mock uses. Long names break and shrink to fit whichever frame it is.
 */
export function DestinationStamp({ name, localName, motif, codes, hue, size, filled, tilt, style, className, motifSize, decorative = true }: {
  name: string;
  localName?: string;
  motif: string;
  codes?: string[];
  hue: Hue;
  size?: "sm" | "lg";
  filled?: boolean;
  tilt?: boolean;
  style?: CSSProperties;
  className?: string;
  motifSize?: number;
  decorative?: boolean;
}) {
  const cls = [className, "sdw-stamp", size && `sdw-stamp--${size}`, filled && "sdw-stamp--filled", `sdw-hue-${hue}`, tilt && "sdw-stamp--tilt"]
    .filter(Boolean).join(" ");
  const a11y = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": `${name}${codes?.length ? `: ${codes.join(", ")}` : ""}` };
  const { lines, em, spacing } = stampName(name);
  return (
    <div className={cls} style={style} {...a11y}>
      <div className="sdw-stamp__inner">
        {localName && size !== "sm" && <span className="sdw-stamp__local">{localName}</span>}
        <Icon name={motif} className="sdw-stamp__motif" style={motifSize ? { width: motifSize, height: motifSize } : undefined} />
        <span className="sdw-stamp__name" style={{ "--em": em, letterSpacing: `${spacing}em` } as CSSProperties}>
          {lines.map((l, i) => <span key={i}>{l}</span>)}
        </span>
        {codes && size !== "sm" && <span className="sdw-stamp__codes" style={{ fontSize: 9 }}>{codes.slice(0, 3).join(" · ")}</span>}
      </div>
    </div>
  );
}

/** Arch-shaped activity sticker. */
/** `iconOnly` when a trip has several, so they take the room of one. */
export function ActivitySticker({ label, icon, hue, small = true, iconOnly }: { label: string; icon: string; hue: Hue; small?: boolean; iconOnly?: boolean }) {
  return (
    <span className={`sdw-arch ${small ? "sdw-arch--sm" : ""} sdw-hue-${hue} ${iconOnly ? "lv-goal-icon" : ""}`} title={iconOnly ? label : undefined}>
      <Icon name={icon} />
      <span className={iconOnly ? "sdw-sr" : "sdw-arch__label"}>{label}</span>
    </span>
  );
}

/** Rotated rank seal; No.1 is the accent. */
export function RankSeal({ rank, small }: { rank: number; small?: boolean }) {
  const style: CSSProperties | undefined = small ? { width: 28, height: 28, fontSize: 12, transform: "none" } : undefined;
  return (
    <span className={`sdw-seal ${rank === 1 ? "sdw-seal--first" : ""}`} role="img" aria-label={`Rank ${rank}`} style={style}>
      {small ? rank : `No.${rank}`}
    </span>
  );
}
