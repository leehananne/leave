"use client";

import { countLeave, leaveOptions, diffDays, fmtDate, fmtRange, airlineShort, num, oneDp, toDate, amount } from "@/lib/domain";
import { ACTIVITY_ICON, getPastTrips, tripHue } from "@/lib/data/repo";
import { useTrips } from "@/lib/use-trips";
import { useSettings } from "@/lib/settings-store";
import { Doodle, TitleTabs, TopBar } from "@/components/ui";
import { DestinationStamp } from "@/components/leave/identity";
import { Key } from "@/components/leave/data";
import { MobileDock } from "@/components/shell/AppShell";

const TILT = ["-4deg", "3deg", "-2deg", "5deg", "-5deg"];

/** Screen 11 · Booked and past trips. */
export function TripsScreen({ tab }: { tab: "booked" | "past" }) {
  const { trips, now } = useTrips();
  const { settings } = useSettings();
  const watching = trips.filter((t) => t.trip.status === "watching").length;
  const booked = trips.filter((t) => t.trip.status === "booked");
  const past = getPastTrips();
  const totals = past.reduce((s, p) => ({ spent: s.spent + p.spent, off: s.off + p.daysOff, leave: s.leave + p.leave }), { spent: 0, off: 0, leave: 0 });
  const year = now.getFullYear();

  return (
    <div className="lv-page" style={{ gap: 14, paddingBottom: 120 }}>
      <div className="lv-only-mobile"><TopBar back={{ href: "/", label: "Leave" }} /></div>
      <TitleTabs
        label="Trips"
        tabs={[
          { label: "Watching", count: watching, href: "/", selected: false },
          { label: "Booked", count: booked.length, href: "/trips?tab=booked", selected: tab === "booked" },
          { label: "Past", count: past.length, href: "/trips?tab=past", selected: tab === "past" },
        ]}
      />

      {tab === "booked" && booked.map(({ trip }) => {
        const b = trip.booking!;
        const leave = countLeave(b.depart, b.ret, leaveOptions(settings, b.outTime));
        const hue = tripHue(trip);
        const inDays = diffDays(now.toISOString().slice(0, 10), b.depart);
        return (
          <div key={trip.id} style={{ display: "contents" }}>
            <article className="lv-ticket" aria-label={`${trip.name}, ${fmtRange(b.depart, b.ret, true)}, booked`}>
              <div style={{ padding: 18, display: "flex", gap: 14, alignItems: "center", background: `var(--sticker-${hue}-fill)`, color: `var(--sticker-${hue}-ink)` }}>
                <DestinationStamp name={trip.name} localName={trip.localName} motif={ACTIVITY_ICON[trip.activity]} hue={hue} motifSize={22}
                  style={{ width: 72, height: 86, "--perf": "9px", "--hole": "3px" } as React.CSSProperties} />
                <div>
                  <p style={{ margin: 0, font: "600 11px/14px var(--font-sans)", letterSpacing: ".08em", textTransform: "uppercase" }}>
                    {inDays > 0 ? `In ${inDays} days` : inDays === 0 ? "Today" : "Travelling"}
                  </p>
                  <h2 className="display-m" style={{ margin: "2px 0 0" }}>{trip.name}</h2>
                  <p style={{ margin: "2px 0 0", fontSize: 14 }}>{fmtRange(b.depart, b.ret, true)}</p>
                </div>
              </div>
              <div style={{ padding: "16px 18px", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8 }}>
                <div><div className="caption sdw-muted">Out · {fmtDate(b.depart)}</div><div className="lv-code">SIN</div><div className="caption sdw-muted">{b.outTime} · {airlineShort(b.carrier)}</div></div>
                <Doodle name="boarding-pass" size={56} />
                <div style={{ textAlign: "right" }}><div className="caption sdw-muted">Back · {fmtDate(b.ret)}</div><div className="lv-code">{b.destinationCode}</div><div className="caption sdw-muted">{b.backTime} · {airlineShort(b.carrier)}</div></div>
              </div>
              <div className="lv-ticket__perf" aria-hidden="true" />
              <div style={{ padding: "14px 18px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="sdw-keys">
                  <Key label="Paid" pre="S$" value={amount(b.paid)} size={20} />
                  <Key label="Days off" value={leave.daysOff} unit="days" size={20} />
                  <Key label="Leave" value={num(leave.leaveDays)} unit={leave.leaveDays === 1 ? "day" : "days"} size={20} />
                </div>
                <div className="sdw-row" style={{ gap: 6 }}>
                  {leave.holidaysCovered.map((h) => <span key={h} className="sdw-chip sdw-chip--holiday">{h}</span>)}
                  <span className="caption sdw-muted">{leave.daysOff} days away for {num(leave.leaveDays)} leave day{leave.leaveDays === 1 ? "" : "s"}</span>
                </div>
              </div>
            </article>
            <p className="caption sdw-muted" style={{ margin: 0, textAlign: "center" }}>
              Booked trips stop price checks and count against your {toDate(b.depart).getUTCFullYear()} leave.
            </p>
          </div>
        );
      })}

      {tab === "past" && (
        <section style={{ background: "var(--surface)", borderRadius: 24, padding: 18, display: "flex", flexDirection: "column", gap: 14 }} aria-label={`${year} so far`}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 className="display-m" style={{ margin: 0 }}>{year} passport</h2>
            <span className="caption sdw-muted">{past.length} trips</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, justifyItems: "center" }} aria-label="Stamps collected">
            {past.map((p, i) => (
              <div key={p.name + p.month} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <DestinationStamp name={p.name} motif={ACTIVITY_ICON[p.activity]} hue={p.hue} size="sm" filled decorative={false} style={{ transform: `rotate(${TILT[i % TILT.length]})` }} />
                <span className="caption sdw-muted">{p.month}</span>
              </div>
            ))}
          </div>
          <div className="sdw-keys">
            <Key label="Spent" pre="S$" value={amount(totals.spent)} size={20} />
            <Key label="Days off" value={totals.off} size={20} />
            <Key label="Leave" value={totals.leave} size={20} sub={`${oneDp(totals.off / totals.leave)}× efficiency`} />
          </div>
        </section>
      )}
      <MobileDock current="home" calendarHref="/trips/japan/calendar" />
    </div>
  );
}
