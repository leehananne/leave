"use client";

import { useState } from "react";
import { AIRLINES } from "@/lib/domain";
import { useSettings } from "@/lib/settings-store";
import { Button, Doodle, Icon, LinkButton, Stepper, Switch } from "@/components/ui";
import { DestinationStamp } from "@/components/leave/identity";

/** The ten carriers shown first; the rest of the allowlist lives under Settings. */
const PICKS = ["CX", "TR", "TK", "BR", "CI", "KE", "OZ", "SQ", "NH", "JL"];

/** Screen 5 · First-run setup: welcome, your leave, airlines you'll fly. */
export function Onboarding({ initialStep }: { initialStep: number }) {
  const [step, setStep] = useState(initialStep);
  const { settings: s, update } = useSettings();
  const toggle = (code: string) =>
    update({ allowlist: s.allowlist.includes(code) ? s.allowlist.filter((c) => c !== code) : [...s.allowlist, code] });

  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", maxWidth: 520, margin: "0 auto" }}>
      {step === 0 && (
        <>
          <div style={{ height: 470, background: "var(--sticker-tomato-fill)", color: "var(--sticker-tomato-ink)", borderRadius: "0 0 40px 40px", display: "grid", placeItems: "center", position: "relative", flex: "none" }}>
            <Doodle name="traveller" width={220} height={232} style={{ backgroundColor: "currentColor" }} />
            <DestinationStamp name="Korea" motif="mountain-snow" hue="sky" filled motifSize={22}
              style={{ position: "absolute", left: 28, top: 70, width: 68, height: 82, transform: "rotate(-10deg)", "--perf": "9px", "--hole": "3px" } as React.CSSProperties} />
            <DestinationStamp name="Taiwan" motif="utensils" hue="mustard" filled motifSize={22}
              style={{ position: "absolute", right: 30, top: 300, width: 68, height: 82, transform: "rotate(9deg)", "--perf": "9px", "--hole": "3px" } as React.CSSProperties} />
          </div>
          <div style={{ padding: "32px 24px 0", display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
            <h1 className="display-xl" style={{ margin: 0 }}>Leave</h1>
            <p style={{ margin: 0, font: "400 17px/24px var(--font-sans)" }}>Get out of Singapore on the fewest leave days.</p>
          </div>
        </>
      )}

      {step === 1 && (
        <div style={{ padding: "72px 24px 0", display: "flex", flexDirection: "column", gap: 22, flex: 1 }}>
          <div><p className="overline sdw-muted" style={{ margin: "0 0 6px" }}>Step 1 of 2</p><h1 className="display-l" style={{ margin: 0 }}>Your leave</h1></div>
          <label className="sdw-field">
            <span className="sdw-field__label">Home airport</span>
            <span className="sdw-select-wrap">
              <select className="sdw-select" value={s.homeAirport} onChange={(e) => update({ homeAirport: e.target.value })}>
                <option value="SIN">SIN · Singapore Changi</option>
              </select>
              <Icon name="chevron-down" />
            </span>
          </label>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div><span className="sdw-field__label">Annual leave</span><p className="caption sdw-muted" style={{ margin: "2px 0 0" }}>Days a year, from your contract</p></div>
            <Stepper label="Annual leave" less="Fewer days" more="More days" width={44} value={s.annualLeave}
              onLess={() => update({ annualLeave: Math.max(0, s.annualLeave - 1) })} onMore={() => update({ annualLeave: Math.min(60, s.annualLeave + 1) })} />
          </div>
          <div className="sdw-card" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 18 }}>
            <Switch id="ob-ev" checked={s.departurePolicy === "evening"} onChange={(v) => update({ departurePolicy: v ? "evening" : "full" })}>
              Weekday flights from 19:00 cost no leave
            </Switch>
            <Switch id="ob-sat" checked={s.saturdayPolicy === "in_lieu"} onChange={(v) => update({ saturdayPolicy: v ? "in_lieu" : "none" })}>
              Saturday public holidays give me a day off in lieu
            </Switch>
            <p className="caption sdw-muted" style={{ margin: 0 }}>Whether a Saturday holiday gets you a weekday off depends on your employer. You can change both later.</p>
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ padding: "72px 24px 0", display: "flex", flexDirection: "column", gap: 16, flex: 1 }}>
          <div>
            <p className="overline sdw-muted" style={{ margin: "0 0 6px" }}>Step 2 of 2</p>
            <h1 className="display-l" style={{ margin: 0 }}>Airlines you&apos;ll fly</h1>
            <p className="sdw-muted" style={{ margin: "8px 0 0", fontSize: 14, lineHeight: "20px" }}>
              I only show flights where every leg is operated by an airline you pick, so codeshares can&apos;t sneak others in.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }} role="group" aria-label="Airline allowlist">
            {PICKS.map((code) => (
              <button key={code} type="button" className="lv-airline-pick" aria-pressed={s.allowlist.includes(code)} onClick={() => toggle(code)}>
                <span className="sdw-airline__mono" aria-hidden="true">{code}</span>
                <span style={{ flex: 1 }}>{code === "TK" ? "Turkish" : AIRLINES[code]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ padding: "16px 24px 32px", display: "flex", flexDirection: "column", gap: 14, alignItems: "center" }}>
        <div className="lv-dots" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} data-on={i === step} />)}</div>
        {step < 2 && <Button variant="primary" size="lg" block onClick={() => setStep(step + 1)}>{step === 0 ? "Set up in a minute" : "Next"}</Button>}
        {step === 2 && <LinkButton href="/trips/new" variant="accent" size="lg" block>Add my first trip</LinkButton>}
        {step > 0 && <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>Back</Button>}
      </div>
    </div>
  );
}
