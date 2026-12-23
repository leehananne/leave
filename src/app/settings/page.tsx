"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useAuth } from "@/lib/auth";
import { fmtRange, num, sgd } from "@/lib/domain";
import { getSampleTrip } from "@/lib/data/repo";
import { usePeople } from "@/lib/people-store";
import { useRanking, useSettings } from "@/lib/settings-store";
import { Button, Icon, Segmented, Slider, Switch, TopBar } from "@/components/ui";
import { LeaveSettings } from "@/components/leave/balance";
import { AvatarStack } from "@/components/leave/people";
import { ExtraDaysOff, SaturdayPolicyField, UserHolidays } from "@/components/leave/days-off";

/** Screen 6 · Settings: ranking weights with a live re-rank preview, and leave policies (R9). */
export default function SettingsPage() {
  const { settings: s, update } = useSettings();
  const preview = useMemo(() => getSampleTrip("japan")!, []);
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

      <LeaveSettings />

      <section className="sdw-card" style={{ padding: "4px 18px" }} aria-label="Leave rules">
        <div className="lv-setrow">
          <label htmlFor="ev" style={{ flex: 1 }}>Evening flights cost no leave</label>
          <Switch id="ev" checked={s.departurePolicy === "evening"} onChange={(v) => update({ departurePolicy: v ? "evening" : "full" })} />
        </div>
        <div style={{ borderTop: "1px solid var(--line)" }}><SaturdayPolicyField /></div>
      </section>

      <ExtraDaysOff />
      <UserHolidays />
      <PeopleLink />

      <section className="sdw-card" style={{ padding: "4px 18px" }} aria-label="Flights">
        <Link className="lv-setrow" href="/settings/airlines">
          <span>Airlines</span>
          <span className="sdw-muted" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {s.allowlist.length} on<Icon name="chevron-right" />
          </span>
        </Link>
        <div className="lv-setrow"><span>New trips</span><span className="sdw-muted">Economy, {s.maxStops === 0 ? "direct only" : `up to ${s.maxStops} stop${s.maxStops > 1 ? "s" : ""}`}</span></div>
        <div className="lv-setrow"><span>Home airport</span><span className="sdw-muted">{s.homeAirport}</span></div>
      </section>

      <section className="sdw-card" style={{ padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }} aria-label="Appearance">
        <span>Theme</span>
        <Segmented label="Theme" value={s.theme} onChange={(theme) => update({ theme })}
          options={[{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
      </section>

      <Account />
    </div>
  );
}

function PeopleLink() {
  const { others } = usePeople();
  return (
    <section className="sdw-card" style={{ padding: "4px 18px" }} aria-label="People">
      <Link className="lv-setrow" href="/settings/people">
        <span>People you travel with</span>
        <span className="sdw-muted" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {others.length ? <AvatarStack people={others} max={4} /> : "Add someone"}<Icon name="chevron-right" />
        </span>
      </Link>
    </section>
  );
}

/** Who is signed in, and signing out. Hidden in sample-data mode (no Supabase). */
function Account() {
  const { auth, signOut } = useAuth();
  const router = useRouter();
  if (auth.status !== "in") return null;
  return (
    <section className="sdw-card" style={{ padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }} aria-label="Account">
      <span style={{ minWidth: 0 }}>
        Signed in
        <span className="caption sdw-muted" style={{ display: "block", overflowWrap: "anywhere" }}>{auth.email}</span>
      </span>
      <Button variant="secondary" size="sm" icon="log-out" onClick={async () => { await signOut(); router.replace("/welcome"); }}>Sign out</Button>
    </section>
  );
}
