"use client";

import { useState } from "react";
import { balanceLines, dayWord, fmtDate, leaveYearName, num, specialLeft, type LeaveRules, type YearBalance } from "@/lib/domain";
import { useLeave, type LeavePicture } from "@/lib/use-leave";
import { useTripSettings } from "@/lib/use-trips";
import { Icon, Segmented, Stepper } from "@/components/ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const LAST_DAY = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const halfStep = (n: number, d: number) => Math.round((n + d) * 2) / 2;

/** "12 of 18 days left" — the headline on Home and in the sidebar. */
export function leaveHeadline(b: YearBalance): string {
  return `${num(b.left)} of ${num(b.total)} ${dayWord(b.total)} left`;
}

/** The small lines under the headline: plans, holidays, lapsing carry, reserve. */
export function leaveNotes(p: LeavePicture, today: string, holidaysAhead: number, reserve: number): string[] {
  const b = p.balance;
  const ahead = `${holidaysAhead} ${holidaysAhead === 1 ? "holiday" : "holidays"} ahead`;
  const notes = [p.tripsPlanned ? `${num(b.wouldUse)} planned · ${ahead}` : ahead];
  if (b.lapsing > 0 && b.lapsesOn && b.lapsesOn >= today) notes.push(`${num(b.lapsing)} carried ${dayWord(b.lapsing)} lapse on ${fmtDate(b.lapsesOn)} unless used`);
  if (b.left < 0) notes.push(`Booked trips use ${num(-b.left)} more than you have`);
  else if (reserve > 0 && b.leftIfAll < reserve) notes.push(`Booking all of them leaves less than your ${num(reserve)}-day reserve`);
  return notes;
}

type Carry = "none" | "some" | "all";
const carryOf = (r: LeaveRules): Carry => (r.carryCap === null ? "all" : r.carryCap > 0 ? "some" : "none");

/** A select that reads as the row's value. */
function RowSelect({ label, value, disabled, onChange, children }: { label: string; value: string | number; disabled?: boolean; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <span className="lv-rowselect">
      <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{children}</select>
      <Icon name="chevron-down" size="sm" />
    </span>
  );
}

/** Carry-over rules: none / up to N days / all, and when carried days lapse. Rows that don't apply are greyed, so nothing moves. */
export function CarryFields({ rules, setRules }: { rules: LeaveRules; setRules: (p: Partial<LeaveRules>) => void }) {
  const carry = carryOf(rules);
  const cap = rules.carryCap || 5;
  return (
    <>
      <div className="lv-setrow">
        <span>Carry over</span>
        <Segmented
          label="Unused days carry over"
          value={carry}
          onChange={(v) => setRules({ carryCap: v === "all" ? null : v === "some" ? cap : 0, ...(v === "none" ? { carryExpiry: null } : {}) })}
          options={[{ value: "none", label: "None" }, { value: "some", label: "Some" }, { value: "all", label: "All" }]}
        />
      </div>
      <div className="lv-setrow" data-off={carry !== "some" || undefined}>
        <span>Up to</span>
        <Stepper label="Most days carried over" less="Fewer days" more="More days" width={44} value={cap} disabled={carry !== "some"}
          onLess={() => setRules({ carryCap: Math.max(1, cap - 1) })} onMore={() => setRules({ carryCap: Math.min(60, cap + 1) })} />
      </div>
      <div className="lv-setrow" data-off={carry === "none" || undefined}>
        <span>Use by</span>
        <RowSelect label="Use carried days by" value={rules.carryExpiry ?? ""} disabled={carry === "none"} onChange={(v) => setRules({ carryExpiry: v || null })}>
          <option value="">Any time</option>
          {MONTHS.map((m, i) => <option key={m} value={`${String(i + 1).padStart(2, "0")}-${LAST_DAY[i]}`}>{LAST_DAY[i]} {m}</option>)}
        </RowSelect>
      </div>
    </>
  );
}

/** Settings · Annual leave: today's HR balance, the standing rules, and how this year and the next add up. */
export function AnnualLeave() {
  const { rules, setRules, setDaysLeftNow, daysLeftNow } = useLeave();
  const now = Math.round(daysLeftNow * 2) / 2;
  return (
    <>
      <div className="lv-box">
        <div className="lv-setrow" style={{ minHeight: 76 }}>
          <span>Days left today<small>From your HR app.<br />Booked trips come off.</small></span>
          <Stepper label="Days left today" less="Half a day less" more="Half a day more" width={44} value={num(now)}
            onLess={() => setDaysLeftNow(Math.max(0, halfStep(now, -0.5)))} onMore={() => setDaysLeftNow(halfStep(now, 0.5))} />
        </div>
      </div>
      <div className="lv-box">
        <div className="lv-setrow">
          <span>Days a year</span>
          <Stepper label="Days a year" less="Fewer days" more="More days" width={44} value={rules.entitlement}
            onLess={() => setRules({ entitlement: Math.max(0, rules.entitlement - 1) })} onMore={() => setRules({ entitlement: Math.min(60, rules.entitlement + 1) })} />
        </div>
        <div className="lv-setrow">
          <span>Year starts</span>
          <RowSelect label="Year starts" value={rules.yearStartMonth} onChange={(v) => setRules({ yearStartMonth: Number(v) })}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>1 {m}</option>)}
          </RowSelect>
        </div>
        <CarryFields rules={rules} setRules={setRules} />
        <div className="lv-setrow" style={{ minHeight: 60 }}>
          <span>Keep spare<small>You&apos;re warned below this</small></span>
          <Stepper label="Days to keep spare" less="Fewer days" more="More days" width={44} value={rules.reserve}
            onLess={() => setRules({ reserve: Math.max(0, rules.reserve - 1) })} onMore={() => setRules({ reserve: Math.min(30, rules.reserve + 1) })} />
        </div>
      </div>
      <HowItAddsUp />
    </>
  );
}

const signed = (n: number) => (n < 0 ? `−${num(-n)}` : num(n));

function HowItAddsUp() {
  const { years, booked, credits, rules, today, daysLeftNow } = useLeave();
  const s = useTripSettings();
  const [at, setAt] = useState<"0" | "1">("0");
  const y = years[Number(at)];
  const lines = balanceLines(y, at === "0" ? { leftToday: daysLeftNow, today, booked, credits, next: years[1] } : { today, booked, credits });
  return (
    <section className="lv-box" style={{ padding: "12px 16px" }} aria-labelledby="lv-sum">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h2 id="lv-sum" style={{ margin: 0, font: "500 15px/20px var(--font-sans)" }}>How it adds up</h2>
        <Segmented label="Year" value={at} onChange={setAt} options={years.map((x, i) => ({ value: i ? "1" as const : "0" as const, label: leaveYearName(x.year, rules.yearStartMonth) }))} />
      </div>
      <dl className="lv-sum">
        {lines.map((l) => <div key={l.label} data-kind={l.kind}><dt>{l.label}</dt><dd>{signed(l.days)}</dd></div>)}
        {specialLeft(s, y.start, y.end, today).map((x) => <div key={x.name}><dt>{x.name}, on top</dt><dd>{num(x.days)}</dd></div>)}
      </dl>
    </section>
  );
}

/** Onboarding · your leave: what's left now, the yearly entitlement, carry-over, and what that makes next year. */
export function OnboardingLeave() {
  const { rules, setRules, setDaysLeftNow, daysLeftNow, years } = useLeave();
  const next = years[1];
  const now = Math.round(daysLeftNow * 2) / 2;
  return (
    <div className="sdw-card" style={{ padding: "4px 18px 12px" }}>
      <div className="lv-setrow">
        <span>Days a year<small>From your contract</small></span>
        <Stepper label="Days a year" less="Fewer days" more="More days" width={44} value={rules.entitlement}
          onLess={() => setRules({ entitlement: Math.max(0, rules.entitlement - 1) })} onMore={() => setRules({ entitlement: Math.min(60, rules.entitlement + 1) })} />
      </div>
      <div className="lv-setrow">
        <span>Days left today<small>From your HR app</small></span>
        <Stepper label="Days left today" less="Half a day less" more="Half a day more" width={52} value={num(now)}
          onLess={() => setDaysLeftNow(Math.max(0, halfStep(now, -0.5)))} onMore={() => setDaysLeftNow(halfStep(now, 0.5))} />
      </div>
      <CarryFields rules={rules} setRules={setRules} />
      <div className="lv-setrow" aria-live="polite">
        <span>{leaveYearName(next.year, rules.yearStartMonth)} leave<small>{num(next.entitlement)} a year + {num(next.carriedIn)} carried over</small></span>
        <strong style={{ fontWeight: 600 }}>{num(next.entitlement + next.carriedIn)} {dayWord(next.entitlement + next.carriedIn)}</strong>
      </div>
    </div>
  );
}
