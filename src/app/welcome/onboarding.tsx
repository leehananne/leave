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
import { SignIn } from "@/components/leave/sign-in";

/** The ten carriers shown first; the rest of the allowlist lives under Settings. */
const PICKS = ["CX", "TR", "TK", "BR", "CI", "KE", "OZ", "SQ", "NH", "JL"];

/** Screen 5 · First-run setup: welcome (and sign-in), your leave, airlines you'll fly. */
export function Onboarding({ initialStep, linkExpired }: { initialStep: number; linkExpired?: boolean }) {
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
          <OnboardingLeave />
          <div className="sdw-card" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 18 }}>
            <Switch id="ob-ev" checked={s.departurePolicy === "evening"} onChange={(v) => update({ departurePolicy: v ? "evening" : "full" })}>
              Weekday flights from 19:00 cost no leave
            </Switch>
            <SaturdayPolicyField id="ob-sat" />
            <p className="caption sdw-muted" style={{ margin: 0 }}>Extra days off, like a Christmas Eve half day, go in Settings. You can change all of this later.</p>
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
        {step === 0 && auth.status === "out" && <SignIn linkExpired={linkExpired} />}
        {step === 0 && (auth.status === "loading" || (auth.status === "in" && status === "loading")) && <p className="caption sdw-muted" style={{ margin: 0 }}>Signing you in…</p>}
        {step === 0 && auth.status === "in" && status === "error" && (
          <Banner kind="error" icon="cloud-off" title="Couldn't load your settings" action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
            Check your connection.
          </Banner>
        )}
        {step === 0 && auth.status === "off" && <Button variant="primary" size="lg" block onClick={() => setStep(1)}>Set up in a minute</Button>}
        {step === 1 && <Button variant="primary" size="lg" block onClick={() => setStep(2)}>Next</Button>}
        {step === 2 && <Button variant="accent" size="lg" block onClick={finish}>Add my first trip</Button>}
        {step > 0 && <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>Back</Button>}
      </div>
    </div>
  );
}
