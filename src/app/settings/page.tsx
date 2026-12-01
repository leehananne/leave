"use client";

import Link from "next/link";
import { useMemo } from "react";
import { fmtRange, num, sgd } from "@/lib/domain";
import { getTrip } from "@/lib/data/repo";
import { useRanking, useSettings } from "@/lib/settings-store";
import { Icon, Segmented, Slider, Stepper, Switch, TopBar } from "@/components/ui";

/** Screen 6 · Settings: ranking weights with a live re-rank preview, and leave policies (R9). */
export default function SettingsPage() {
  const { settings: s, update } = useSettings();
  const preview = useMemo(() => getTrip("japan")!, []);
  const { top } = useRanking(preview);

  return (
    <div className="lv-page" style={{ gap: 12, paddingBottom: 40 }}>
      <div className="lv-only-mobile"><TopBar back={{ href: "/", label: "Trips" }} /></div>
      <h1 className="display-l" style={{ margin: 0 }}>Settings</h1>

      <section className="sdw-card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }} aria-labelledby="rk">
        <h2 className="overline sdw-muted" id="rk" style={{ margin: 0 }}>Ranking</h2>
        <Slider id="lam" label="A leave day is worth" value={s.lambda} min={0} max={500} step={25} format={(v) => sgd(v)} onChange={(v) => update({ lambda: v })} />
        <Slider id="mu" label="How much season matters" value={s.mu} min={0} max={1200} step={50} format={(v) => sgd(v)} onChange={(v) => update({ mu: v })} />
        <div style={{ background: "var(--surface-sunken)", borderRadius: "var(--radius-md)", padding: "10px 14px" }} aria-live="polite">
          <p className="caption sdw-muted" style={{ margin: "0 0 4px" }}>{preview.name} · live preview</p>
          <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {top.map((w) => (
              <li key={w.key} style={{ display: "grid", gridTemplateColumns: "22px 1fr auto", gap: 8, alignItems: "baseline", padding: "4px 0", font: "400 13px/18px var(--font-sans)" }}>
                <span style={{ font: "italic 400 16px/1 var(--font-display)" }}>{w.rank}</span>
                <span>{fmtRange(w.depart, w.ret)} · {num(w.leave.leaveDays)} leave</span>
                <strong style={{ fontVariantNumeric: "tabular-nums" }}>{sgd(w.cost)}</strong>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="sdw-card" style={{ padding: "4px 18px" }} aria-label="Leave rules">
        <div className="lv-setrow">
          <span>Annual leave</span>
          <Stepper label="Annual leave" less="Fewer days" more="More days" width={44} value={s.annualLeave}
            onLess={() => update({ annualLeave: Math.max(0, s.annualLeave - 1) })} onMore={() => update({ annualLeave: Math.min(60, s.annualLeave + 1) })} />
        </div>
        <div className="lv-setrow">
          <label htmlFor="ev" style={{ flex: 1 }}>Evening flights cost no leave</label>
          <Switch id="ev" checked={s.departurePolicy === "evening"} onChange={(v) => update({ departurePolicy: v ? "evening" : "full" })} />
        </div>
        <div className="lv-setrow">
          <label htmlFor="sat" style={{ flex: 1 }}>Day in lieu for Saturday holidays</label>
          <Switch id="sat" checked={s.saturdayPolicy === "in_lieu"} onChange={(v) => update({ saturdayPolicy: v ? "in_lieu" : "none" })} />
        </div>
      </section>

      <section className="sdw-card" style={{ padding: "4px 18px" }} aria-label="Flights">
        <Link className="lv-setrow" href="/welcome?step=2">
          <span>Airlines &amp; cabin</span>
          <span className="sdw-muted" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {s.allowlist.length} · Economy · ≤{s.maxStops} stop<Icon name="chevron-right" />
          </span>
        </Link>
        <div className="lv-setrow"><span>Home airport</span><span className="sdw-muted">{s.homeAirport}</span></div>
      </section>

      <section className="sdw-card" style={{ padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }} aria-label="Appearance">
        <span>Theme</span>
        <Segmented label="Theme" value={s.theme} onChange={(theme) => update({ theme })}
          options={[{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
      </section>
    </div>
  );
}
