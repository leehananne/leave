import Link from "next/link";
import { airlineShort, amount, countLeave, dayWord, diffDays, fmtDate, fmtRange, leaveOptions, num, type ISODate, type Settings } from "@/lib/domain";
import { ACTIVITY_ICON, tripHue } from "@/lib/data/repo";
import type { Trip } from "@/lib/data/types";
import { Doodle } from "@/components/ui";
import { Key } from "./data";
import { DestinationStamp } from "./identity";
import { peopleOn } from "./trips";

function when(depart: ISODate, ret: ISODate, today: ISODate): string {
  const days = diffDays(today, depart);
  if (days > 0) return days === 1 ? "Tomorrow" : `In ${days} days`;
  if (days === 0) return "Today";
  return ret >= today ? "Travelling" : "Done";
}

/** A booked trip as a boarding pass. With `href`, all of it is the link. */
export function Ticket({ trip, settings, today, href }: { trip: Trip; settings: Settings; today: ISODate; href?: string }) {
  const b = trip.booking;
  if (!b) return null;
  const leave = countLeave(b.depart, b.ret, leaveOptions(settings, b.outTime));
  const hue = tripHue(trip);
  const people = peopleOn(trip);
  const flight = (time?: string) => [time, b.carrier && airlineShort(b.carrier)].filter(Boolean).join(" · ");
  const label = `${trip.name}, ${fmtRange(b.depart, b.ret, true)}, booked`;
  const body = (
    <>
      <div style={{ padding: 18, display: "flex", gap: 14, alignItems: "center", background: `var(--sticker-${hue}-fill)`, color: `var(--sticker-${hue}-ink)` }}>
        <DestinationStamp name={trip.name} localName={trip.localName} motif={ACTIVITY_ICON[trip.activity]} hue={hue} motifSize={22}
          style={{ width: 72, height: 86, "--perf": "9px", "--hole": "3px" } as React.CSSProperties} />
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, font: "600 11px/14px var(--font-sans)", letterSpacing: ".08em", textTransform: "uppercase" }}>{when(b.depart, b.ret, today)}</p>
          <h2 className="display-m" style={{ margin: "2px 0 0" }}>{trip.name}</h2>
          <p style={{ margin: "2px 0 0", fontSize: 14 }}>{fmtRange(b.depart, b.ret, true)}</p>
        </div>
      </div>
      <div style={{ padding: "16px 18px", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8 }}>
        <div>
          <div className="caption sdw-muted">Out · {fmtDate(b.depart)}</div>
          <div className="lv-code">{trip.origin ?? "SIN"}</div>
          <div className="caption sdw-muted">{flight(b.outTime)}</div>
        </div>
        <Doodle name="boarding-pass" size={56} />
        <div style={{ textAlign: "right" }}>
          <div className="caption sdw-muted">Back · {fmtDate(b.ret)}</div>
          <div className="lv-code">{b.destinationCode}</div>
          <div className="caption sdw-muted">{flight(b.backTime)}</div>
        </div>
      </div>
      <div className="lv-ticket__perf" aria-hidden="true" />
      <div style={{ padding: "14px 18px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="sdw-keys">
          <Key label={people > 1 ? `Paid for ${people}` : "Paid"} pre={b.paid != null ? "S$" : undefined} value={b.paid != null ? amount(b.paid) : "–"} size={20} />
          <Key label="Days off" value={leave.daysOff} unit="days" size={20} />
          <Key label="Leave" value={num(leave.leaveDays)} unit={dayWord(leave.leaveDays)} size={20} />
        </div>
        {leave.holidaysCovered.length > 0 && (
          <div className="sdw-row" style={{ gap: 6 }}>
            {leave.holidaysCovered.map((h) => <span key={h} className="sdw-chip sdw-chip--holiday">{h}</span>)}
          </div>
        )}
      </div>
    </>
  );
  return href
    ? <Link className="lv-ticket" href={href} aria-label={label}>{body}</Link>
    : <article className="lv-ticket" aria-label={label}>{body}</article>;
}
