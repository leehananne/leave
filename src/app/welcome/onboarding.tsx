"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings-store";
import { Banner, Button, Doodle, Icon, Switch } from "@/components/ui";
import { AirlinePicker } from "@/components/leave/airlines";
import { OnboardingLeave } from "@/components/leave/balance";
import { SaturdayRow } from "@/components/leave/days-off";
import { DestinationStamp } from "@/components/leave/identity";
import { SignIn, type LinkProblem } from "@/components/leave/sign-in";
import { LAST } from "./steps";

/** Screen 5 · First-run setup: welcome (and sign-in), your leave, how leave counts, airlines you'll fly. */
export function Onboarding({ initialStep, linkProblem }: { initialStep: number; linkProblem?: LinkProblem }) {
  const router = useRouter();
  const { auth } = useAuth();
  const { settings: s, update, status, onboarded, finishOnboarding, retry } = useSettings();
  const [step, setStep] = useState(initialStep);
  const signedIn = auth.status === "in" && status === "ready";

  const finishing = useRef(false);

  // Signed out: only the welcome step (with sign-in). Signed in: home if setup is done, whichever step the address says; else on to setup.
  useEffect(() => {
    if (auth.status === "out" && step > 0) setStep(0);
    if (!signedIn || finishing.current) return;
    if (onboarded) router.replace("/");
    else if (step === 0) setStep(1);
  }, [auth.status, signedIn, onboarded, step, router]);

  const finish = () => {
    finishing.current = true; // on to the first trip, not home
    finishOnboarding();
    router.push("/trips/new");
  };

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
            <p>More trips, fewer leave days.</p>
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
            <div className="sdw-card" style={{ padding: "4px 18px" }}>
              <SaturdayRow />
              <div className="lv-setrow" style={{ minHeight: 60 }}>
                <label htmlFor="ob-ev">Evening departures are free<small>Fly after 7 pm, use no leave</small></label>
                <Switch id="ob-ev" checked={s.departurePolicy === "evening"} onChange={(v) => update({ departurePolicy: v ? "evening" : "full" })} />
              </div>
            </div>
            <p className="caption sdw-muted" style={{ margin: 0 }}>You can change this later in Settings.</p>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          {head("Airlines you'll fly")}
          <div className="lv-fit__body lv-airlines-body">
            <AirlinePicker />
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
        {step === LAST && (
          // Nothing is on to begin with, and without an airline there'd be no flights to show.
          <Button variant="accent" size="lg" block onClick={finish} disabled={s.allowlist.length === 0}>
            {s.allowlist.length === 0 ? "Pick an airline to continue" : "Add my first trip"}
          </Button>
        )}
      </div>
    </div>
  );
}
