"use client";

import { dayWord, fmtDate, num, type LeaveRules, type YearBalance } from "@/lib/domain";
import type { LeavePicture } from "@/lib/use-leave";
import { useLeave } from "@/lib/use-leave";
import { Icon, Segmented, Stepper } from "@/components/ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LAST_DAY = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const halfStep = (n: number, d: number) => Math.round((n + d) * 2) / 2;

/** "12 of 18 days left" — the headline on Home and in the sidebar. */
export function leaveHeadline(b: YearBalance): string {
  return `${num(b.left)} of ${num(b.total)} ${dayWord(b.total)} left`;
}

/** The small lines under the headline: plans, holidays, lapsing carry, reserve. */
export function leaveNotes(p: LeavePicture, today: string, holidaysAhead: number, reserve: number): string[] {
  const b = p.balance;
  const notes = [
    p.tripsPlanned
      ? `${num(b.wouldUse)} planned across ${p.tripsPlanned} ${p.tripsPlanned === 1 ? "trip" : "trips"} · ${holidaysAhead} public ${holidaysAhead === 1 ? "holiday" : "holidays"} ahead`
      : `${holidaysAhead} public ${holidaysAhead === 1 ? "holiday" : "holidays"} ahead`,
  ];
  if (b.lapsing > 0 && b.lapsesOn && b.lapsesOn >= today) notes.push(`${num(b.lapsing)} carried ${dayWord(b.lapsing)} lapse on ${fmtDate(b.lapsesOn)} unless used`);
  if (b.left < 0) notes.push(`Booked trips use ${num(-b.left)} more than you have`);
  else if (reserve > 0 && b.leftIfAll < reserve) notes.push(`Booking all of them leaves less than your ${num(reserve)}-day reserve`);
  return notes;
}

type Carry = "none" | "some" | "all";
const carryOf = (r: LeaveRules): Carry => (r.carryCap === null ? "all" : r.carryCap > 0 ? "some" : "none");

/** Carry-over rules: none / up to N days / all, and when carried days lapse. */
export function CarryFields({ rules, setRules }: { rules: LeaveRules; setRules: (p: Partial<LeaveRules>) => void }) {
  const carry = carryOf(rules);
  return (
    <>
      <div className="lv-setrow" style={{ flexWrap: "wrap" }}>
        <span>Unused days carry over</span>
        <Segmented
          label="Unused days carry over"
          value={carry}
          onChange={(v) => setRules({ carryCap: v === "all" ? null : v === "some" ? Math.max(1, rules.carryCap ?? 5) : 0, ...(v === "none" ? { carryExpiry: null } : {}) })}
          options={[{ value: "none", label: "None" }, { value: "some", label: "Some" }, { value: "all", label: "All" }]}
        />
      </div>
      {carry === "some" && (
        <div className="lv-setrow">
          <span>Up to</span>
          <Stepper label="Most days carried over" less="Fewer days" more="More days" width={44} value={rules.carryCap ?? 0}
            onLess={() => setRules({ carryCap: Math.max(1, (rules.carryCap ?? 1) - 1) })} onMore={() => setRules({ carryCap: Math.min(60, (rules.carryCap ?? 0) + 1) })} />
        </div>
      )}
      {carry !== "none" && (
        <label className="lv-setrow">
          <span>Carried days expire</span>
          <span className="sdw-select-wrap" style={{ width: 150 }}>
            <select className="sdw-select" value={rules.carryExpiry ?? ""} onChange={(e) => setRules({ carryExpiry: e.target.value || null })}>
              <option value="">Never</option>
              {MONTHS.map((m, i) => {
                const v = `${String(i + 1).padStart(2, "0")}-${LAST_DAY[i]}`;
                return <option key={v} value={v}>End of {m}</option>;
              })}
            </select>
            <Icon name="chevron-down" />
          </span>
        </label>
      )}
    </>
  );
}

/** Settings · Leave: today's HR balance, the standing rules, and a per-year breakdown. */
export function LeaveSettings() {
  const { years, rules, setRules, setEntry, setDaysLeftNow, daysLeftNow, today } = useLeave();
  const now = Math.round(daysLeftNow * 2) / 2;
  return (
    <section className="sdw-card" style={{ padding: "4px 18px 12px" }} aria-labelledby="lv-leave">
      <h2 className="overline sdw-muted" id="lv-leave" style={{ margin: "14px 0 2px" }}>Leave</h2>
      <div className="lv-setrow">
        <span>Days left now</span>
        <Stepper label="Days left now" less="Half a day less" more="Half a day more" width={52} value={num(now)}
          onLess={() => setDaysLeftNow(halfStep(now, -0.5))} onMore={() => setDaysLeftNow(halfStep(now, 0.5))} />
      </div>
      <p className="caption sdw-muted" style={{ margin: "0 0 8px" }}>
        As your HR system shows it today. Booked trips leaving from {fmtDate(today)} on come off this; floating extra days off are added on top.
      </p>
      <div className="lv-setrow">
        <span>Days a year</span>
        <Stepper label="Days a year" less="Fewer days" more="More days" width={44} value={rules.entitlement}
          onLess={() => setRules({ entitlement: Math.max(0, rules.entitlement - 1) })} onMore={() => setRules({ entitlement: Math.min(60, rules.entitlement + 1) })} />
      </div>
      <CarryFields rules={rules} setRules={setRules} />
      <label className="lv-setrow">
        <span>Leave year starts</span>
        <span className="sdw-select-wrap" style={{ width: 150 }}>
          <select className="sdw-select" value={rules.yearStartMonth} onChange={(e) => setRules({ yearStartMonth: Number(e.target.value) })}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>1 {m}</option>)}
          </select>
          <Icon name="chevron-down" />
        </span>
      </label>
      <div className="lv-setrow">
        <span>Keep in reserve</span>
        <Stepper label="Days to keep in reserve" less="Fewer days" more="More days" width={44} value={rules.reserve}
          onLess={() => setRules({ reserve: Math.max(0, rules.reserve - 1) })} onMore={() => setRules({ reserve: Math.min(30, rules.reserve + 1) })} />
      </div>
      <p className="caption sdw-muted" style={{ margin: "0 0 4px" }}>A warning only: trips that dip into it are still shown.</p>

      {years.map((y) => (
        <details key={y.year} className="lv-yeardetail">
          <summary>{yearLabel(y, rules)} breakdown</summary>
          <dl>
            <Row label={`Days for ${y.year}`}>
              <Stepper label={`Days for ${y.year}`} less="Fewer days" more="More days" width={44} value={y.entitlement}
                onLess={() => setEntry(y.year, { entitlement: Math.max(0, y.entitlement - 1) })} onMore={() => setEntry(y.year, { entitlement: Math.min(60, y.entitlement + 1) })} />
            </Row>
            <Row label="Carried in">
              <Stepper label={`Carried into ${y.year}`} less="Half a day less" more="Half a day more" width={44} value={num(y.carriedIn)}
                onLess={() => setEntry(y.year, { carriedIn: Math.max(0, halfStep(y.carriedIn, -0.5)) })} onMore={() => setEntry(y.year, { carriedIn: halfStep(y.carriedIn, 0.5) })} />
            </Row>
            <Row label="Already taken">
              <Stepper label={`Taken in ${y.year}`} less="Half a day less" more="Half a day more" width={44} value={num(y.taken)}
                onLess={() => setEntry(y.year, { taken: Math.max(0, halfStep(y.taken, -0.5)) })} onMore={() => setEntry(y.year, { taken: halfStep(y.taken, 0.5) })} />
            </Row>
            {y.extra > 0 && <Row label="Extra days off"><span>+{num(y.extra)}</span></Row>}
            {y.adjustment !== 0 && <Row label="Other adjustments"><span>{y.adjustment > 0 ? "+" : ""}{num(y.adjustment)}</span></Row>}
            <Row label="Booked trips"><span>{y.booked > 0 ? `−${num(y.booked)}` : "0"}</span></Row>
            {y.lapsing > 0 && y.lapsesOn && <Row label={`Lapses ${fmtDate(y.lapsesOn)}`}><span>−{num(y.lapsing)}</span></Row>}
            <Row label="Left"><strong>{num(y.left)}</strong></Row>
            {y.wouldUse > 0 && <Row label="Watched trips would use"><span>{num(y.wouldUse)}</span></Row>}
          </dl>
        </details>
      ))}
    </section>
  );
}

function yearLabel(y: YearBalance, r: LeaveRules) {
  return r.yearStartMonth === 1 ? String(y.year) : `${MONTHS[r.yearStartMonth - 1]} ${y.year} – ${MONTHS[(r.yearStartMonth + 10) % 12]} ${y.year + 1}`;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="lv-yeardetail__row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Onboarding · your leave: what's left now, the yearly entitlement, carry-over. */
export function OnboardingLeave() {
  const { rules, setRules, setDaysLeftNow, daysLeftNow } = useLeave();
  const now = Math.round(daysLeftNow * 2) / 2;
  return (
    <div className="sdw-card" style={{ padding: "4px 18px 12px" }}>
      <div className="lv-setrow">
        <span>Days a year<span className="caption sdw-muted" style={{ display: "block" }}>From your contract</span></span>
        <Stepper label="Days a year" less="Fewer days" more="More days" width={44} value={rules.entitlement}
          onLess={() => setRules({ entitlement: Math.max(0, rules.entitlement - 1) })} onMore={() => setRules({ entitlement: Math.min(60, rules.entitlement + 1) })} />
      </div>
      <div className="lv-setrow">
        <span>Days left now<span className="caption sdw-muted" style={{ display: "block" }}>From your HR system</span></span>
        <Stepper label="Days left now" less="Half a day less" more="Half a day more" width={52} value={num(now)}
          onLess={() => setDaysLeftNow(halfStep(now, -0.5))} onMore={() => setDaysLeftNow(halfStep(now, 0.5))} />
      </div>
      <CarryFields rules={rules} setRules={setRules} />
    </div>
  );
}
