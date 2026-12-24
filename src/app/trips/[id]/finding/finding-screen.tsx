"use client";

import { useEffect, useState } from "react";
import { SG_HOLIDAYS, amount, dayWord, num, partyOf, toISO, totalPrice } from "@/lib/domain";
import { ACTIVITY_ICON, tripHue } from "@/lib/data/repo";
import type { Trip } from "@/lib/data/types";
import { TripGate } from "@/components/leave/trip-gate";
import { usePeople } from "@/lib/people-store";
import { useRanking } from "@/lib/use-trips";
import { Button, Doodle, Icon, LinkButton } from "@/components/ui";
import { useFareRun } from "@/lib/fare-run";
import { windowsOnSale } from "@/lib/fares/refresh";
import { useNow } from "@/lib/use-now";
import { useTripStore } from "@/lib/trips-store";
import { DestinationStamp } from "@/components/leave/identity";
import { FirstTripGuide } from "@/components/leave/first-trip";
import { seenFirstTrip } from "@/lib/first-trip";
import { Key } from "@/components/leave/data";

/**
 * Screen 3 · Finding windows. Mirrors the pipeline in architecture.md §1:
 * count leave → screen prices → price the shortlist → rank.
 * Signed in, the steps follow the fare job's run (useFareRun → fare_refreshes). Sample trips, already priced,
 * play the stages through on a timer to show what a first search looks like.
 */
export function FindingScreen({ id }: { id: string }) {
  return <TripGate id={id}>{(trip) => <Finding trip={trip} />}</TripGate>;
}

type Mode = "sim" | "progress" | "done" | "failed" | "waiting" | "unpriced";
const STAGE_STEP = { screening: 2, pricing: 3, ranking: 4, done: 5 } as const;

function Finding({ trip }: { trip: Trip }) {
  const { all } = useRanking(trip);
  const { others } = usePeople();
  const party = partyOf(trip, others);
  const { trips, sample, checkPrices } = useTripStore();
  // Decided once, on the way in: the guide stays up while the search moves on behind it.
  const [guide, setGuide] = useState(() => trips.length === 1 && !seenFirstTrip());
  const run = useFareRun(trip);
  const simulate = sample && !!trip.fetchedAt && all.length > 0;
  const [simStage, setSimStage] = useState(1);
  useEffect(() => {
    if (!simulate) return;
    const t = setInterval(() => setSimStage((s) => Math.min(4, s + 1)), 1800);
    return () => clearInterval(t);
  }, [simulate]);

  const mode: Mode = simulate ? "sim"
    : run.phase === "starting" || run.phase === "running" ? "progress"
    : run.phase === "done" || (run.phase === "idle" && trip.fetchedAt) ? "done"
    : run.phase === "failed" ? "failed"
    : run.phase === "unavailable" || sample ? "waiting"
    : "unpriced";
  const stage = mode === "sim" ? simStage
    : mode === "progress" ? STAGE_STEP[run.stage ?? "screening"]
    : mode === "done" ? 5
    : mode === "failed" ? STAGE_STEP[run.stage && run.stage !== "done" ? run.stage : "screening"]
    : 2;
  const stuck = mode === "waiting" || mode === "unpriced" || mode === "failed";

  const windows = windowsOnSale(trip, toISO(useNow())).length;
  const holidays = SG_HOLIDAYS.filter((h) => h.observed >= trip.earliest && h.observed <= trip.latest).length;
  const rankedOn = party.mild.length ? "fare, leave, season and weather" : "fare, leave and season";
  const screenedNote = run.screened != null && stage > 2 ? `${num(run.screened)} departure dates priced` : "Cheapest fare for each departure date";
  const pricedNote = run.priced != null && stage > 3 ? `${run.priced} window${run.priced === 1 ? "" : "s"} priced on your airlines` : "Real flights, only on your airlines";
  const steps: [string, string][] = [
    ["Counting leave on the SG calendar", trip.schoolHolidays ? `${windows} windows in the school holidays` : `${windows} windows · ${holidays} public holiday${holidays === 1 ? "" : "s"}`],
    ["Screening prices",
      mode === "waiting" ? "Waiting: fare checks aren't connected"
      : mode === "unpriced" ? "Not checked yet"
      : mode === "failed" && stage === 2 ? "Stopped: see above" : screenedNote],
    ["Pricing the shortlist", mode === "failed" && stage === 3 ? "Stopped: see above" : pricedNote],
    ["Ranking your top 3", `On ${rankedOn}`],
  ];
  const from = all.length ? Math.min(...all.map(totalPrice)) : undefined;
  const minLeave = all.length ? Math.min(...all.map((w) => w.leave.leaveDays)) : undefined;
  const lo = Math.min(...trip.lengths), hi = Math.max(...trip.lengths);
  // The tiles are there from the start, so nothing moves when their numbers come in.
  const showKeys = mode === "sim" || mode === "progress" || (mode === "done" && all.length > 0);
  const known = from != null && (stage >= 3 || mode === "done");

  const ideas = !all.length && !!trip.airlineIdeas?.length;

  const title = {
    sim: stage >= 4 ? "Almost there" : "Finding your windows",
    progress: stage >= 4 ? "Almost there" : "Finding your windows",
    done: all.length ? "Your top 3 are ready" : ideas ? "None of your airlines go there" : "No prices to rank",
    failed: "The fare check stopped",
    waiting: "Trip saved",
    unpriced: "Trip saved",
  }[mode];
  const subtitle = {
    sim: stage >= 4 ? "Ranking now." : "This takes about a minute. You can leave.",
    progress: stage >= 4 ? "Ranking now." : "This takes about a minute. You can leave.",
    done: all.length ? `Ranked on ${rankedOn}.` : ideas ? "Other airlines do. See if you'd fly any of them." : trip.noFaresReason ?? "No flights fit your dates and airlines.",
    failed: run.message ?? "Something went wrong.",
    waiting: run.message ? `Its date windows are counted. ${run.message}` : "Its date windows are counted. Prices come in once fare checks are connected.",
    unpriced: "Its date windows are counted. Prices haven't been checked yet.",
  }[mode];

  if (guide) {
    const ready = (mode === "done" && all.length > 0) || (mode === "sim" && stage >= 4);
    return <FirstTripGuide trip={trip} search={ready ? "ready" : mode === "sim" || mode === "progress" ? "running" : "stopped"} onDone={() => setGuide(false)} />;
  }

  return (
    <div className="lv-page lv-fit lv-finding">
      {/* Flexes to whatever the steps and button leave; the route is anchored to SIN at the bottom-left. */}
      <div className="lv-hero lv-finding__hero" aria-hidden="true">
        <svg className="lv-finding__map" viewBox="0 0 390 300" preserveAspectRatio="xMinYMax slice">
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
          <h1 className="display-l" style={{ margin: 0 }}>{title}</h1>
          <p className="sdw-muted" style={{ margin: "6px 0 0" }}>{subtitle}</p>
        </div>

        <ol className="lv-steps">
          {steps.map(([label, detail], i) => {
            const n = i + 1, done = n < stage, active = n === stage;
            return (
              <li key={label} className={`lv-step ${done ? "lv-step--done" : ""} ${active ? "lv-step--active" : ""} ${n > stage ? "lv-step--todo" : ""}`}>
                <span className="lv-step__dot">
                  {done && <Icon name="check" size="sm" />}
                  {active && (mode === "failed" ? <Icon name="cloud-off" size="sm" /> : stuck ? <Icon name="clock" size="sm" /> : <span className="sdw-btn__spin" style={{ width: 14, height: 14 }} />)}
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span className="lv-step__label" style={{ font: "500 15px/20px var(--font-sans)" }}>{label}{done && <span className="sdw-sr"> (done)</span>}</span>
                  <span className="caption sdw-muted lv-step__detail">{detail}</span>
                </span>
              </li>
            );
          })}
        </ol>

        {showKeys && (
          <div className="sdw-keys" aria-label="Early look">
            <Key label={party.size > 1 ? `From, for ${party.size}` : "From"} pre={!known ? undefined : mode === "sim" ? "~S$" : "S$"} value={known ? amount(from) : "–"} indicative={known && mode === "sim"} size={20} />
            <Key label="Days off" value={lo === hi ? lo : `${lo}–${hi}`} size={20} />
            <Key label="Leave from" value={known ? num(minLeave!) : "–"} unit={known ? dayWord(minLeave!) : undefined} size={20} />
          </div>
        )}
      </div>

      <div className="lv-finding__foot">
        {mode === "failed" || mode === "unpriced" ? (
          <>
            <Button variant="primary" size="lg" block onClick={() => void checkPrices(trip.id)}>{mode === "failed" ? "Try again" : "Check prices"}</Button>
            <LinkButton href={`/trips/${trip.id}`} variant="ghost" block>Go to trip</LinkButton>
          </>
        ) : mode === "waiting" || (mode === "done" && !all.length) ? (
          <LinkButton href={`/trips/${trip.id}`} variant="primary" size="lg" block>{mode === "done" && ideas ? "See which airlines do" : "Go to trip"}</LinkButton>
        ) : mode === "done" || (mode === "sim" && stage >= 4) ? (
          <LinkButton href={`/trips/${trip.id}`} variant="primary" size="lg" block>See your top 3</LinkButton>
        ) : (
          <LinkButton href="/" variant="secondary" size="lg" block>Back to trips</LinkButton>
        )}
      </div>
    </div>
  );
}
