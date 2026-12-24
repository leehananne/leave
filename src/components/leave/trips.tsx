import Link from "next/link";
import { addDays, fmtRange, headcount, monthShort, num, sgd, SOLO, toDate, totalPrice, type RankedWindow } from "@/lib/domain";
import { monthsLabel } from "@/lib/data/trip-draft";
import type { Trip } from "@/lib/data/types";
import { goalsOf } from "@/lib/data/goals";
import { ACTIVITY_ICON, ACTIVITY_LABEL, goalsLabel, tripHue } from "@/lib/data/repo";
import { DestinationStamp } from "./identity";
import { Chip } from "@/components/ui";
import { BookingSignal, KeyStats, StaleChip } from "./data";

export function lengthLabel(t: Pick<Trip, "lengths">): string {
  const lo = Math.min(...t.lengths), hi = Math.max(...t.lengths);
  return lo === hi ? `${lo} days` : `${lo}–${hi} days`;
}

/** "Oct–Dec 2027": when it leaves. With departure months set, those months and the year of the last one. */
export function rangeLabel(t: Pick<Trip, "earliest" | "latest" | "lengths" | "months">): string {
  if (t.months?.length) {
    const lastDepart = addDays(t.latest, -(Math.max(...t.lengths) - 1));
    return `${monthsLabel(t.months)} ${toDate(lastDepart).getUTCFullYear()}`;
  }
  const a = toDate(t.earliest), b = toDate(t.latest);
  const ma = monthShort(a.getUTCMonth()), mb = monthShort(b.getUTCMonth());
  return ma === mb ? `${ma} ${b.getUTCFullYear()}` : `${ma}–${mb} ${b.getUTCFullYear()}`;
}

/** Everyone on the trip, the person included. */
export const peopleOn = (t: Pick<Trip, "seats">) => headcount(t.seats ?? SOLO);

const CABIN_LABEL: Record<Trip["cabin"], string> = { economy: "Economy", premium: "Premium economy", business: "Business" };

/** "Economy · ≤1 stop", plus the trip's leave cap when it has one. */
export function flightsLabel(t: Pick<Trip, "cabin" | "maxStops" | "maxLeave">): string {
  const stops = t.maxStops === 0 ? "direct only" : `≤${t.maxStops} stop${t.maxStops > 1 ? "s" : ""}`;
  return [CABIN_LABEL[t.cabin], stops, t.maxLeave != null && `≤${num(t.maxLeave)} leave`].filter(Boolean).join(" · ");
}

function cardLabel(t: Trip, best: RankedWindow | undefined, stale?: string) {
  if (!best) return `${t.name}, ${goalsLabel(t).toLowerCase()}. ${t.status === "paused" ? "Paused. " : ""}No windows yet.`;
  const tail = t.status === "paused" ? "Paused." : stale ? `Prices ${stale}.` : best.signal ? `${{ good: "Good", typical: "Typical", high: "High" }[best.signal]} price.` : "";
  return `${t.name}, ${goalsLabel(t).toLowerCase()}. Best window ${fmtRange(best.depart, best.ret)}, ${sgd(totalPrice(best), best.confidence === "indicative")}${peopleOn(t) > 1 ? ` for ${peopleOn(t)} people` : ""}, ${best.leave.daysOff} days off, ${num(best.leave.leaveDays)} leave days. ${tail}`.trim();
}

/** The one chip a card has room for: paused, then old prices, then whether to book. */
function TripState({ trip, best, stale }: { trip: Trip; best?: RankedWindow; stale?: string }) {
  if (trip.status === "paused") return <Chip icon="circle-pause">Paused</Chip>;
  if (stale) return <StaleChip label={stale} />;
  return best ? <BookingSignal signal={best.signal} /> : null;
}

/** Hero trip card on Home: the trip with a good price or the next one up (TripCard README, expanded). */
export function TripCardExpanded({ trip, best, stale, change }: { trip: Trip; best?: RankedWindow; stale?: string; change?: number }) {
  const hue = tripHue(trip);
  return (
    <Link className="sdw-trip" href={`/trips/${trip.id}`} aria-label={cardLabel(trip, best, stale)}>
      <div className="sdw-trip__top">
        <DestinationStamp name={trip.name} localName={trip.localName} motif={ACTIVITY_ICON[trip.activity]} codes={trip.airports.filter((c) => c !== "NRT")}
          hue={hue} filled tilt style={{ width: 92, height: 110 }} motifSize={28} />
        <div className="sdw-trip__body">
          <p className="overline sdw-muted" style={{ margin: "0 0 4px" }}>
            {lengthLabel(trip)} · {best ? `${monthShort(toDate(best.depart).getUTCMonth())} ${toDate(best.depart).getUTCFullYear()}` : rangeLabel(trip)}
          </p>
          <h3 className="sdw-trip__title">{trip.name}</h3>
          <div className="sdw-row" style={{ marginTop: 10 }}>
            <TripState trip={trip} best={best} stale={stale} />
          </div>
          {change != null && change !== 0 && (
            <p className="caption sdw-muted" style={{ margin: "8px 0 0" }}>
              {change < 0 ? "Down" : "Up"} {sgd(Math.abs(change))} this month
            </p>
          )}
        </div>
      </div>
      {best && (
        <div>
          <p className="caption sdw-muted" style={{ margin: "0 0 8px" }}>Best window · {fmtRange(best.depart, best.ret)}</p>
          <KeyStats w={best} subs={false} people={peopleOn(trip)} />
        </div>
      )}
    </Link>
  );
}

export function TripCardCompact({ trip, best, stale }: { trip: Trip; best?: RankedWindow; stale?: string }) {
  const hue = tripHue(trip);
  return (
    <Link
      className="sdw-trip sdw-trip--compact"
      href={`/trips/${trip.id}`}
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "14px 16px" }}
      aria-label={cardLabel(trip, best, stale)}
    >
      <DestinationStamp name={trip.name} motif={ACTIVITY_ICON[trip.activity]} hue={hue} size="sm" filled={!stale} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h3 className="sdw-trip__title" style={{ margin: 0 }}>{trip.name}</h3>
          <TripState trip={trip} best={best} stale={stale} />
        </div>
        <div className="sdw-trip__meta">
          {ACTIVITY_LABEL[trip.activity]}{goalsOf(trip).length > 1 && ` +${goalsOf(trip).length - 1}`} · {best ? fmtRange(best.depart, best.ret) : trip.noFaresReason ? "No flights found" : rangeLabel(trip)}
        </div>
      </div>
      {best && <div style={{ width: "100%" }}><KeyStats w={best} subs={false} size={20} people={peopleOn(trip)} /></div>}
    </Link>
  );
}
