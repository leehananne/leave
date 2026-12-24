import type { CSSProperties, ReactNode } from "react";
import {
  ARCHETYPE_LABEL, SIGNAL_LABEL, airlineName, amount, dayWord, dowLetter, fmtDate, fmtRange, flightTime, median, nameList, num, oneDp, sgd,
  totalPrice, weatherFeel, type Archetype, type CostComponents, type LeaveDay, type LeaveResult, type Person, type PricedWindow, type PricePoint, type RankedWindow,
  type Signal, type Weather, type WeatherFeel,
} from "@/lib/domain";
import { Icon, type IconName } from "@/components/ui/Icon";
import { AirlineLogo } from "./airlines";

/* ---------- KeyStats: Price · Days off · Leave, always as three tiles ---------- */
export function Key({ label, icon, pre, value, unit, sub, indicative, compact = true, size, subStyle }: {
  label: string; icon?: IconName; pre?: string; value: ReactNode; unit?: string; sub?: ReactNode;
  indicative?: boolean; compact?: boolean; size?: number; subStyle?: CSSProperties;
}) {
  return (
    <div className={`sdw-key ${compact ? "sdw-key--compact" : ""} ${indicative ? "sdw-key--indicative" : ""}`}>
      <span className="sdw-key__label">{icon && <Icon name={icon} />}{label}</span>
      <span className="sdw-key__value" style={size ? { fontSize: size } : undefined}>
        {pre && <span className="sdw-key__pre">{pre}</span>}
        {value}
        {unit && <span className="sdw-key__unit">{unit}</span>}
      </span>
      {sub && <span className="sdw-key__sub" style={subStyle}>{sub}</span>}
    </div>
  );
}

/** "1.8× leave": days away for each leave day spent. Nothing when it costs none. */
export const perLeaveDay = (leave: Pick<LeaveResult, "leaveDays" | "efficiency">) =>
  leave.leaveDays > 0 ? `${oneDp(leave.efficiency)}× leave` : undefined;

/** `people`: how many the price covers. For a group it's the total, and the leave is only the person's own (D-020). */
export function KeyStats({ w, size, subs = true, people = 1, priceSub }: {
  w: Pick<RankedWindow, "price" | "bagFee" | "confidence" | "signal" | "leave" | "depart" | "ret">;
  size?: number; subs?: boolean; people?: number; priceSub?: ReactNode;
}) {
  const group = people > 1;
  const ind = w.confidence === "indicative";
  const L = w.leave.leaveDays;
  return (
    <div className={`sdw-keys${group && subs ? " lv-keys--group" : ""}`}>
      <Key label={group ? (subs ? allOfYou(people) : `Price for ${people}`) : "Price"} pre={ind ? "~S$" : "S$"} value={amount(w.price)} indicative={ind} size={size}
        sub={subs ? priceSub ?? (group ? eachLabel(w, people) : <PriceNote w={w} />) : undefined} />
      <Key label="Days off" icon={subs ? "sun" : undefined} value={w.leave.daysOff} unit={dayWord(w.leave.daysOff)} size={size}
        sub={subs ? perLeaveDay(w.leave) : undefined} />
      <Key label={group && subs ? "Your leave" : "Leave"} icon={subs ? "calendar-minus" : undefined} value={num(L)} unit={dayWord(L)} size={size}
        sub={subs ? specialNote(w.leave) ?? (L === 0 ? "None needed" : undefined) : undefined} />
    </div>
  );
}

/** "+ 1 birthday": special leave used on top of annual leave (D-025). A long name, or more than one, is just "special". */
export function specialNote(leave: Pick<LeaveResult, "special">): string | undefined {
  if (!leave.special.length) return undefined;
  const [first, ...rest] = leave.special;
  const short = first.name.replace(/\s+leave$/i, "").toLowerCase();
  return `+ ${num(leave.special.reduce((n, u) => n + u.days, 0))} ${rest.length || short.length > 9 ? "special" : short}`;
}

export const allOfYou = (people: number) => (people === 2 ? "Both of you" : `All ${people} of you`);

/** The group's price shared out evenly, which is what ranking compares. */
export const eachLabel = (w: Pick<RankedWindow, "price" | "confidence" | "bagFee">, people: number) =>
  `about ${sgd(w.price / people)} each${w.confidence === "indicative" && w.bagFee ? ` · +S$${amount(w.bagFee)} bags` : ""}`;

/** "Estimate" for a price that hasn't been checked against a real flight. */
export const estimateLabel = (w: Pick<RankedWindow, "bagFee">) => (w.bagFee ? `Estimate · +S$${w.bagFee} bags` : "Estimate");

/** Under a price: whether it's an estimate, else whether it's a good one. */
function PriceNote({ w }: { w: Pick<RankedWindow, "confidence" | "bagFee" | "signal"> }) {
  if (w.confidence === "indicative") return <>{estimateLabel(w)}</>;
  return w.signal ? <span style={{ color: `var(--${w.signal}-fg)`, fontWeight: 500 }}>{SIGNAL_LABEL[w.signal]}</span> : null;
}

/* ---------- Booking signal: never colour alone — icon + fixed word ---------- */
const SIGNAL_ICON: Record<Signal, IconName> = { good: "trending-down", typical: "minus", high: "trending-up" };
/** Nothing when there's no signal: no label beats a guessed one. */
export function BookingSignal({ signal }: { signal?: Signal }) {
  if (!signal) return null;
  return (
    <span className={`sdw-signal sdw-signal--${signal}`}>
      <Icon name={SIGNAL_ICON[signal]} />
      {SIGNAL_LABEL[signal]}
    </span>
  );
}

export function StaleChip({ label }: { label: string }) {
  return <span className="sdw-chip sdw-chip--stale"><Icon name="clock" size="sm" />{label}</span>;
}

/* ---------- Archetype badges (fixed words, fixed order) ---------- */
const ARCH_ICON: Record<Archetype, IconName> = { best: "sparkles", cheapest: "piggy-bank", leave: "calendar-minus", season: "sun", value: "scale" };
/** What a window is best for. "Best overall" only shows by itself: beside another badge it just repeats No.1. */
export function ArchetypeBadges({ archetypes, bagsExtra }: { archetypes: Archetype[]; bagsExtra?: boolean }) {
  const shown = archetypes.length > 1 ? archetypes.filter((a) => a !== "best") : archetypes;
  return (
    <>
      {shown.map((a) => (
        <span key={a} className={`sdw-badge ${a === "best" ? "sdw-badge--lead" : ""}`}>
          <Icon name={ARCH_ICON[a]} />
          {ARCHETYPE_LABEL[a]}
        </span>
      ))}
      {bagsExtra && <span className="sdw-chip sdw-chip--info"><Icon name="luggage" size="sm" />Bags extra</span>}
    </>
  );
}

/* ---------- Airline chip ---------- */
export function AirlineChip({ w }: { w: Pick<RankedWindow, "carrier" | "operatingCarrier" | "stops" | "via" | "flightMinutes"> }) {
  const route = `${w.stops === 0 ? "Direct" : `${w.stops} stop${w.stops > 1 ? "s" : ""}${w.via ? ` · ${w.via}` : ""}`} · ${flightTime(w.flightMinutes)} flight`;
  const codeshare = w.operatingCarrier && w.operatingCarrier !== w.carrier;
  return (
    <div className="sdw-airline">
      <AirlineLogo code={w.carrier} />
      <span>
        <span className="sdw-airline__name">{airlineName(w.carrier)}</span>
        <br />
        <span className="sdw-airline__sub">{route}</span>
        {codeshare && (
          <span className="sdw-airline__flags">
            <span className="sdw-chip sdw-chip--info"><Icon name="repeat" size="sm" />Operated by {airlineName(w.operatingCarrier!)}</span>
          </span>
        )}
      </span>
    </div>
  );
}

/* ---------- Leave pips: one per day, kind encoded by shape too ---------- */
const PIP_WHY: Record<LeaveDay["kind"], string> = { leave: "leave day", weekend: "weekend", free: "free day, no leave", holiday: "public holiday", special: "special leave" };
export function LeavePips({ days }: { days: LeaveDay[] }) {
  const count = (k: LeaveDay["kind"]) => days.filter((d) => d.kind === k).length;
  const parts = [
    count("free") && `${count("free")} free days`,
    count("weekend") && `${count("weekend")} weekend days`,
    count("holiday") && `${count("holiday")} public holidays`,
    count("special") && `${count("special")} ${days.find((d) => d.kind === "special")!.holidayName}`,
    `${days.filter((d) => d.kind === "leave").reduce((s, d) => s + d.cost, 0)} leave days`,
  ].filter(Boolean);
  return (
    <div className="sdw-pips" role="img" aria-label={parts.join(", ")}>
      {days.map((d) => (
        <span key={d.date} title={`${fmtDate(d.date)}: ${d.holidayName ?? PIP_WHY[d.kind]}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
          <span className={`sdw-pip sdw-pip--${d.kind}`} />
          <span style={{ font: "500 10px/12px var(--font-sans)", color: "var(--ink-muted)" }}>{dowLetter(d.date)}</span>
        </span>
      ))}
    </div>
  );
}

/** What the pips mean, for the kinds in `days`: all of a trip's windows, so it stays the same from one to the next. */
export function PipLegend({ days }: { days: LeaveDay[] }) {
  const has = (...kinds: LeaveDay["kind"][]) => days.some((d) => kinds.includes(d.kind));
  const names = [...new Set(days.filter((d) => d.kind === "special").map((d) => d.holidayName!))];
  const items: [LeaveDay["kind"], string, boolean][] = [
    ["leave", "Leave day", has("leave")], ["holiday", "Public holiday", has("holiday")],
    ["special", names.length === 1 && names[0].length <= 14 ? names[0] : "Special leave", has("special")], ["free", "No leave", has("free", "weekend")],
  ];
  return (
    <span className="lv-piplegend" aria-hidden="true">
      {items.filter(([, , shown]) => shown).map(([kind, label]) => <span key={kind}><i className={`sdw-pip sdw-pip--${kind}`} /><span>{label}</span></span>)}
    </span>
  );
}

/* ---------- Season fit: 5 steps, count readable without colour ---------- */
export function SeasonIndicator({ score, note }: { score: number; note: string }) {
  const on = Math.ceil(score * 5);
  return (
    <span className="sdw-season">
      <span className="sdw-season__steps" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => <span key={i} className={`sdw-season__step ${i <= on ? "sdw-season__step--on" : ""}`} />)}
      </span>
      <span><span className="sdw-season__score">{score.toFixed(2)}</span> · {note}</span>
    </span>
  );
}

/** The season score with its reason, and a note when everyone else is travelling too. */
export function SeasonLine({ w }: { w: Pick<PricedWindow, "season" | "seasonNote" | "seasonWhy" | "crowds"> }) {
  return (
    <span className="lv-season">
      <SeasonIndicator score={w.season} note={w.seasonNote} />
      {/* One line per goal, so none breaks in the middle. */}
      {w.seasonWhy?.split(" · ").map((why) => <small key={why}>{why}</small>)}
      {w.crowds && <small className="lv-season__crowds"><Icon name="users" size="sm" />{w.crowds} crowds</small>}
    </span>
  );
}

/* ---------- Weather: what it's like there, and for whom it matters ---------- */
const FEEL: Record<WeatherFeel, { word: string; icon: IconName; tone: string }> = {
  easy: { word: "Easy on", icon: "check", tone: "var(--good-fg)" },
  warm: { word: "Warm for", icon: "sun", tone: "var(--ink-muted)" },
  hot: { word: "Hot for", icon: "sun", tone: "var(--high-fg)" },
  cold: { word: "Cold for", icon: "snowflake", tone: "var(--ink-muted)" },
  freezing: { word: "Freezing for", icon: "snowflake", tone: "var(--high-fg)" },
};
export function WeatherLine({ weather, mild }: { weather?: Weather; mild: Person[] }) {
  if (!weather) return <span className="caption sdw-muted">No climate figures for here, so weather isn&apos;t counted</span>;
  const feel = FEEL[weatherFeel(weather)];
  return (
    <span className="lv-weather">
      <span>{[weather.season, `${Math.round(weather.low)}–${Math.round(weather.high)}°C`].filter(Boolean).join(" · ")}</span>
      {mild.length > 0 && <small style={{ color: feel.tone }}><Icon name={feel.icon} size="sm" />{feel.word} {nameList(mild)}</small>}
    </span>
  );
}

/* ---------- Sparkline: 30-day snapshots ---------- */
export function Sparkline({ points, width = 140, height = 36 }: { points?: PricePoint[]; width?: number; height?: number }) {
  if (!points || points.length < 3) return <span className="caption sdw-muted">Not enough history yet</span>;
  const ps = points.map((p) => p.price);
  const lo = Math.min(...ps), hi = Math.max(...ps), pad = 4;
  const x = (i: number) => (i / (ps.length - 1)) * width;
  const y = (v: number) => pad + (hi === lo ? 0.5 : 1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const d = ps.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lowI = ps.indexOf(lo);
  const change = ps[ps.length - 1] - ps[0];
  const dir = change < 0 ? "down" : change > 0 ? "up" : "flat";
  return (
    <span className="sdw-spark">
      <svg width={width} height={height} role="img" aria-label={`30 days: from ${sgd(ps[0])} to ${sgd(ps[ps.length - 1])}, low ${sgd(lo)}`}>
        <line className="sdw-spark__base" x1={0} x2={width} y1={y(median(ps))} y2={y(median(ps))} />
        <path className="sdw-spark__line" d={d} />
        <circle className="sdw-spark__low" cx={x(lowI)} cy={y(lo)} r={3} />
        <circle className="sdw-spark__dot" cx={x(ps.length - 1)} cy={y(ps[ps.length - 1])} r={2.5} />
      </svg>
      <span className={`sdw-trend sdw-trend--${dir}`}>
        <Icon name={dir === "down" ? "arrow-down-right" : dir === "up" ? "arrow-up-right" : "minus"} size="sm" />
        {dir === "flat" ? "Flat" : `${dir === "down" ? "−" : "+"}S$${amount(Math.abs(change))}`}
      </span>
    </span>
  );
}

/* ---------- Score breakdown: stacked bar on a shared scale, every segment labelled ---------- */
export const COMPONENT_LABEL: Record<keyof CostComponents, string> = { price: "Fare", leave: "Leave", season: "Season", weather: "Weather", stops: "Stops", duration: "Flight time" };
export function ScoreBreakdown({ w, scaleMax, title }: { w: RankedWindow; scaleMax: number; title?: ReactNode }) {
  const keys = Object.keys(w.components) as (keyof CostComponents)[];
  const cost = (k: keyof CostComponents) => w.components[k] ?? 0;
  const label = keys.filter((k) => cost(k) > 0.5).map((k) => `${COMPONENT_LABEL[k]} ${sgd(cost(k))}`).join(", ");
  return (
    <div>
      <div className="sdw-breakdown__total">
        <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>{title}</span>
        <strong>{sgd(w.cost)}</strong>
      </div>
      <div className="sdw-breakdown__bar" style={{ marginTop: 6 }} role="img" aria-label={`No.${w.rank}: ${label}`}>
        {keys.map((k) => cost(k) > 0.5 && (
          <span key={k} className={`sdw-breakdown__seg v-${k}`} style={{ width: `${(cost(k) / scaleMax) * 100}%` }} />
        ))}
      </div>
    </div>
  );
}

export function windowAriaLabel(w: RankedWindow): string {
  return `${fmtRange(w.depart, w.ret)}: ${sgd(totalPrice(w), w.confidence === "indicative")}, ${w.leave.daysOff} days off, ${num(w.leave.leaveDays)} leave days`;
}
