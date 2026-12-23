"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { AIRLINES } from "@/lib/domain";
import { useSettings } from "@/lib/settings-store";
import { Banner, Button, Doodle, Icon, Switch } from "@/components/ui";
import { OnboardingLeave } from "@/components/leave/balance";
import { SaturdayPolicyField } from "@/components/leave/days-off";
import { DestinationStamp } from "@/components/leave/identity";
import { SignIn, type LinkProblem } from "@/components/leave/sign-in";
import { LAST } from "./steps";

/** The ten carriers shown first; the rest of the allowlist lives under Settings. */
const PICKS = ["CX", "TR", "TK", "BR", "CI", "KE", "OZ", "SQ", "NH", "JL"];

/** Screen 5 · First-run setup: welcome (and sign-in), your leave, how leave counts, airlines you'll fly. */
export function Onboarding({ initialStep, linkProblem }: { initialStep: number; linkProblem?: LinkProblem }) {
  const router = useRouter();
  const { auth } = useAuth();
  const { settings: s, update, status, onboarded, finishOnboarding, retry } = useSettings();
  const [step, setStep] = useState(initialStep);
  const signedIn = auth.status === "in" && status === "ready";

  // Signed out: only the welcome step (with sign-in). Just signed in: on to setup, or home if it's done.
  useEffect(() => {
    if (auth.status === "out" && step > 0) setStep(0);
    if (signedIn && step === 0) {
      if (onboarded) router.replace("/");
      else setStep(1);
    }
  }, [auth.status, signedIn, onboarded, step, router]);

  const finish = () => {
    finishOnboarding();
    router.push("/trips/new");
  };
  const toggle = (code: string) =>
    update({ allowlist: s.allowlist.includes(code) ? s.allowlist.filter((c) => c !== code) : [...s.allowlist, code] });

  const back = step > 1 || (step === 1 && auth.status === "off");
  const head = (title: string) => (
    <header className="lv-onb-head">
      <div className="lv-onb-head__row">
        {back ? (
          <button type="button" className="sdw-topbar__link" onClick={() => setStep(step - 1)}><Icon name="chevron-left" />Back</button>
        ) : <span />}
        <span className="overline sdw-muted">Step {step} of {LAST}</span>
      </div>
      <h1 className="display-l" style={{ margin: 0 }}>{title}</h1>
    </header>
  );

  // Every step is one screen tall (lv-fit). Steps 1–3 keep the title and button in place; only the middle can
  // scroll, and only if it can't fit (very short screens, large text, or a long Saturday-holiday list).
  return (
    <div className={`lv-onb lv-fit${step === 0 ? " lv-welcome" : ""}`}>
      {step === 0 && (
        <>
          {/* Fills whatever height the text and sign-in form leave. */}
          <div className="lv-welcome__hero">
            <Doodle name="traveller" className="lv-welcome__art" style={{ backgroundColor: "currentColor" }} />
            <DestinationStamp name="Korea" motif="mountain-snow" hue="sky" filled motifSize={22} className="lv-welcome__stamp lv-welcome__stamp--a"
              style={{ width: 68, height: 82, "--perf": "9px", "--hole": "3px" } as React.CSSProperties} />
            <DestinationStamp name="Taiwan" motif="utensils" hue="mustard" filled motifSize={22} className="lv-welcome__stamp lv-welcome__stamp--b"
              style={{ width: 68, height: 82, "--perf": "9px", "--hole": "3px" } as React.CSSProperties} />
          </div>
          <div className="lv-welcome__intro">
            <h1 className="display-xl" style={{ margin: 0 }}>Leave</h1>
            <p>Get out of Singapore on the fewest leave days.</p>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          {head("Your leave")}
          <div className="lv-fit__body lv-onb-body">
            <label className="sdw-field">
              <span className="sdw-field__label">Home airport</span>
              <span className="sdw-select-wrap">
                <select className="sdw-select" value={s.homeAirport} onChange={(e) => update({ homeAirport: e.target.value })}>
                  <option value="SIN">SIN · Singapore Changi</option>
                </select>
                <Icon name="chevron-down" />
              </span>
            </label>
            <OnboardingLeave />
          </div>
        </>
      )}

      {step === 2 && (
        <>
          {head("How leave counts")}
          <div className="lv-fit__body lv-onb-body">
            <div className="sdw-card" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 18 }}>
              <Switch id="ob-ev" checked={s.departurePolicy === "evening"} onChange={(v) => update({ departurePolicy: v ? "evening" : "full" })}>
                Weekday flights from 19:00 cost no leave
              </Switch>
              <SaturdayPolicyField id="ob-sat" />
            </div>
            <p className="caption sdw-muted" style={{ margin: 0 }}>Extra days off, like a Christmas Eve half day, go in Settings. You can change all of this later.</p>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          {head("Airlines you'll fly")}
          <div className="lv-fit__body lv-onb-body">
            <p className="sdw-muted" style={{ margin: 0, fontSize: 14, lineHeight: "20px" }}>
              I only show flights where every leg is operated by an airline you pick, so codeshares can&apos;t sneak others in.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }} role="group" aria-label="Airline allowlist">
              {PICKS.map((code) => (
                <button key={code} type="button" className="lv-airline-pick" aria-pressed={s.allowlist.includes(code)} onClick={() => toggle(code)}>
                  <span className="sdw-airline__mono" aria-hidden="true">{code}</span>
                  <span style={{ flex: 1 }}>{code === "TK" ? "Turkish" : AIRLINES[code]}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="lv-onb-foot">
        <div className="lv-dots" aria-hidden="true">{Array.from({ length: LAST + 1 }, (_, i) => <span key={i} data-on={i === step} />)}</div>
        {step === 0 && auth.status === "out" && <SignIn linkProblem={linkProblem} />}
        {step === 0 && (auth.status === "loading" || (auth.status === "in" && status === "loading")) && <p className="caption sdw-muted" style={{ margin: 0 }}>Signing you in…</p>}
        {step === 0 && auth.status === "in" && status === "error" && (
          <Banner kind="error" icon="cloud-off" title="Couldn't load your settings" action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
            Check your connection.
          </Banner>
        )}
        {step === 0 && auth.status === "off" && <Button variant="primary" size="lg" block onClick={() => setStep(1)}>Set up in a minute</Button>}
        {step > 0 && step < LAST && <Button variant="primary" size="lg" block onClick={() => setStep(step + 1)}>Next</Button>}
        {step === LAST && <Button variant="accent" size="lg" block onClick={finish}>Add my first trip</Button>}
      </div>
    </div>
  );
}
