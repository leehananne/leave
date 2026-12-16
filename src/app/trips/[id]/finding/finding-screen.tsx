"use client";

import { useEffect, useState } from "react";
import { SG_HOLIDAYS, amount, enumerateWindows, num, totalPrice } from "@/lib/domain";
import { ACTIVITY_ICON, tripHue } from "@/lib/data/repo";
import type { Trip } from "@/lib/data/types";
import { TripGate } from "@/components/leave/trip-gate";
import { useRanking } from "@/lib/settings-store";
import { Doodle, Icon, LinkButton } from "@/components/ui";
import { DestinationStamp } from "@/components/leave/identity";
import { Key } from "@/components/leave/data";

/**
 * Screen 3 · Finding windows. Mirrors the pipeline in architecture.md §1:
 * count leave → screen prices → price the shortlist → rank.
 * Stage progress is simulated here; the jobs will report real status once they exist.
 */
export function FindingScreen({ id }: { id: string }) {
  return <TripGate id={id}>{(trip) => <Finding trip={trip} />}</TripGate>;
}

function Finding({ trip }: { trip: Trip }) {
  const { all } = useRanking(trip);
  // A saved trip nobody has priced yet stops at screening: the fare job isn't connected, so don't pretend.
  // Sample trips (already priced) still play the stages through, to show what a first search looks like.
  const waiting = !trip.fetchedAt;
  const [stage, setStage] = useState(waiting ? 2 : 1);
  useEffect(() => {
    if (waiting) return;
    const t = setInterval(() => setStage((s) => Math.min(4, s + 1)), 1800);
    return () => clearInterval(t);
  }, [waiting]);

  const windows = enumerateWindows(trip.earliest, trip.latest, trip.lengths, trip.months).length;
  const holidays = SG_HOLIDAYS.filter((h) => h.observed >= trip.earliest && h.observed <= trip.latest).length;
  const steps: [string, string][] = [
    ["Counting leave on the SG calendar", `${windows} windows · ${holidays} public holiday${holidays === 1 ? "" : "s"} · evening departures free`],
    ["Screening prices", waiting ? "Waiting: fare checks aren't connected yet" : "Calendar prices for every window (indicative)"],
    ["Pricing the shortlist", "Real itineraries, allowlisted airlines only"],
    ["Ranking your top 3", "Fare + leave + season, then spread the dates"],
  ];
  const from = all.length ? Math.min(...all.map(totalPrice)) : undefined;
  const minLeave = all.length ? Math.min(...all.map((w) => w.leave.leaveDays)) : undefined;
  const lo = Math.min(...trip.lengths), hi = Math.max(...trip.lengths);

  return (
    <div className="lv-page lv-fit lv-finding">
      {/* Flexes to whatever the steps and button leave; the route is anchored to SIN at the bottom-left. */}
      <div className="lv-hero lv-finding__hero" aria-hidden="true">
        <svg className="lv-finding__map" viewBox="0 0 390 300" preserveAspectRatio="xMidYMax slice">
          <path d="M40 240 C 120 220, 150 120, 250 130 S 340 70, 360 50" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 12" />
          <circle cx="40" cy="240" r="7" fill="currentColor" />
          <text x="22" y="270" fill="currentColor" style={{ font: "700 11px/14px var(--font-sans)", letterSpacing: ".14em" }}>SIN</text>
        </svg>
        <Doodle name="plane" size={96} className="lv-fly lv-finding__plane" style={{ backgroundColor: "currentColor" }} />
        <DestinationStamp name={trip.name} localName={trip.localName} motif={ACTIVITY_ICON[trip.activity]} hue={tripHue(trip)} filled className="lv-finding__stamp"
          style={{ width: 72, height: 86, "--perf": "9px", "--hole": "3px" } as React.CSSProperties} motifSize={20} />
      </div>

      <div className="lv-finding__body">
        <div role="status" aria-live="polite">
          <h1 className="display-l" style={{ margin: 0 }}>{waiting ? "Trip saved" : stage >= 4 ? "Almost there" : "Finding your windows"}</h1>
          <p className="sdw-muted" style={{ margin: "6px 0 0" }}>
            {waiting
              ? "Its date windows are counted. Prices come in once fare checks are connected."
              : stage >= 4 ? "Ranking now. This takes a few seconds." : "First search for a trip takes a few minutes. You can leave this screen."}
          </p>
        </div>

        <ol className="lv-steps">
          {steps.map(([label, detail], i) => {
            const n = i + 1, done = n < stage, active = n === stage;
            return (
              <li key={label} className={`lv-step ${done ? "lv-step--done" : ""} ${active ? "lv-step--active" : ""} ${n > stage ? "lv-step--todo" : ""}`}>
                <span className="lv-step__dot">
                  {done && <Icon name="check" size="sm" />}
                  {active && (waiting ? <Icon name="clock" size="sm" /> : <span className="sdw-btn__spin" style={{ width: 14, height: 14 }} />)}
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span className="lv-step__label" style={{ font: "500 15px/20px var(--font-sans)" }}>{label}{done && <span className="sdw-sr"> (done)</span>}</span>
                  <span className="caption sdw-muted lv-step__detail">{detail}</span>
                </span>
              </li>
            );
          })}
        </ol>

        {stage >= 3 && from != null && (
          <div className="sdw-keys" aria-label="Early look, indicative">
            <Key label="From" pre="~S$" value={amount(from)} indicative size={20} />
            <Key label="Days off" value={lo === hi ? lo : `${lo}–${hi}`} size={20} />
            <Key label="Leave from" value={num(minLeave!)} unit="days" size={20} />
          </div>
        )}
      </div>

      <div className="lv-finding__foot">
        {waiting ? (
          <LinkButton href={`/trips/${trip.id}`} variant="primary" size="lg" block>Go to trip</LinkButton>
        ) : stage >= 4 ? (
          <LinkButton href={`/trips/${trip.id}`} variant="primary" size="lg" block>See your top 3</LinkButton>
        ) : (
          <LinkButton href="/" variant="secondary" size="lg" block>Notify me when it&apos;s ready</LinkButton>
        )}
      </div>
    </div>
  );
}
