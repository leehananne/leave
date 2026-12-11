"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import type { Activity } from "@/lib/data/types";
import { ACTIVITY_HUE, ACTIVITY_ICON } from "@/lib/data/repo";
import { Banner, Doodle, Icon, NOT_CONNECTED, Segmented, Stepper, TopBar, useToast } from "@/components/ui";

const GOALS: { id: Activity; label: string; doodle: string }[] = [
  { id: "foliage", label: "Foliage", doodle: "leaf" },
  { id: "skiing", label: "Skiing", doodle: "snowman" },
  { id: "beach", label: "Beach", doodle: "waves" },
  { id: "food", label: "Food", doodle: "cutlery" },
  { id: "city", label: "Wander", doodle: "balloon" },
  { id: "hiking", label: "Hiking", doodle: "mountain" },
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Airports a destination resolves to; the chat/intake confirms these (requirements.md chat flow step 1). */
const AIRPORTS: Record<string, { label: string; codes: string }[]> = {
  japan: [{ label: "Tokyo", codes: "HND NRT" }, { label: "Osaka", codes: "KIX" }, { label: "Sapporo", codes: "CTS" }],
  korea: [{ label: "Seoul", codes: "ICN" }, { label: "Busan", codes: "PUS" }],
  taiwan: [{ label: "Taipei", codes: "TPE" }, { label: "Kaohsiung", codes: "KHH" }],
};

/** Peak windows the season table would suggest; seed copy until season_scores is populated. */
const SEASON_HINT: Partial<Record<Activity, string>> = {
  foliage: "Foliage in Japan usually peaks mid-Nov to early Dec. I'll look across Oct–Dec 2027.",
  skiing: "Powder is usually best from mid-Jan to late Feb. I'll look across Jan–Feb.",
  beach: "I'll look at the driest months for this destination.",
};

/** Screen 2a · Add trip — tiles first, with chat as the fallback. */
export function AddTripForm({ initial, editId }: { initial: { dest: string; goal: Activity; min: number; max: number }; editId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [dest, setDest] = useState(initial.dest);
  const options = AIRPORTS[dest.trim().toLowerCase()] ?? [];
  const [picked, setPicked] = useState<string[]>(options.slice(0, 2).map((o) => o.label));
  const [goal, setGoal] = useState<Activity>(initial.goal);
  const [when, setWhen] = useState<"best" | "months">("best");
  const [months, setMonths] = useState<Record<string, boolean>>({ Oct: true, Nov: true });
  const [len, setLen] = useState({ min: initial.min, max: initial.max });
  const hue = "red";

  const submit = () => {
    // The fare pipeline isn't wired yet; the seeded Japan trip shows what a first search looks like.
    if (dest.trim().toLowerCase() === "japan") router.push("/trips/japan/finding");
    else toast.show(NOT_CONNECTED);
  };

  return (
    // One screen: top bar and actions stay put; the form between them is sized to fit and scrolls only if it can't.
    <div className="lv-page lv-fit lv-add">
      <TopBar
        back={{ href: editId ? `/trips/${editId}` : "/", label: "Cancel", chevron: false }}
        title={editId ? "Edit trip" : "New trip"}
        right={<Link className="sdw-topbar__link" href="/trips/new/chat">Use chat</Link>}
      />

      <div className="lv-fit__body lv-add__body">
      <section className="lv-add__sec">
        <h1 className="display-l lv-add__title" style={{ margin: 0 }}>Where to?</h1>
        <div className="sdw-search">
          <Icon name="search" />
          <label htmlFor="dest" className="sdw-sr">Destination</label>
          <input id="dest" className="sdw-input" value={dest} onChange={(e) => { setDest(e.target.value); setPicked([]); }}
            placeholder="City, country or region" style={{ background: "var(--surface)", borderColor: "var(--line-strong)" }} />
        </div>
        {options.length > 0 && (
          <div className="sdw-row lv-chiprow">
            {options.map((o) => picked.includes(o.label) ? (
              <span key={o.label} className="sdw-chip sdw-chip--remove" style={{ height: 32, background: `var(--sticker-${hue}-fill)`, color: `var(--sticker-${hue}-ink)` }}>
                {o.label} · {o.codes}
                <button type="button" aria-label={`Remove ${o.label}`} onClick={() => setPicked(picked.filter((p) => p !== o.label))}>
                  <Icon name="x" size="sm" />
                </button>
              </span>
            ) : (
              <button key={o.label} type="button" className="sdw-chip sdw-chip--outline" style={{ height: 32 }} onClick={() => setPicked([...picked, o.label])}>
                <Icon name="plus" size="sm" />{o.label}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="lv-add__sec">
        <h2 className="title" style={{ margin: 0 }}>What for?</h2>
        <div className="lv-goals" role="group" aria-label="Trip goal">
          {GOALS.map((g) => (
            <button key={g.id} type="button" className="lv-goal" aria-pressed={goal === g.id} onClick={() => setGoal(g.id)}
              style={{ background: `var(--sticker-${ACTIVITY_HUE[g.id]}-fill)`, color: `var(--sticker-${ACTIVITY_HUE[g.id]}-ink)` }}>
              <Doodle name={g.doodle} size={42} className="lv-goal__art" style={{ backgroundColor: "currentColor" }} />
              <span>{g.label}</span>
              {goal === g.id && <span className="lv-goal__check"><Icon name="check" size="sm" /></span>}
            </button>
          ))}
        </div>
      </section>

      <section className="lv-add__sec">
        <div className="lv-add__row">
          <h2 className="title" style={{ margin: 0 }}>When?</h2>
          <Segmented label="When" value={when} onChange={setWhen}
            options={[{ value: "best", label: "Best season" }, { value: "months", label: "Pick months" }]} />
        </div>
        {when === "best" ? (
          <Banner kind="info" icon={ACTIVITY_ICON[goal]}>
            {SEASON_HINT[goal] ?? "I'll look across the months that suit this best in the next year."}
          </Banner>
        ) : (
          <div className="lv-months" role="group" aria-label="Months">
            {MONTHS.map((mo) => (
              <button key={mo} type="button" className="sdw-seg__item" aria-pressed={!!months[mo]} onClick={() => setMonths({ ...months, [mo]: !months[mo] })}>
                {mo}
              </button>
            ))}
          </div>
        )}
      </section>

      <section style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 className="title" style={{ margin: 0 }}>How long?</h2>
          <p className="caption sdw-muted" style={{ margin: "2px 0 0" }}>Days away, door to door</p>
        </div>
        <Stepper
          label="Trip length" less="Shorter" more="Longer"
          value={len.min === len.max ? `${len.min} d` : `${len.min}–${len.max} d`}
          onLess={() => setLen({ min: Math.max(2, len.min - 1), max: Math.max(3, len.max - 1) })}
          onMore={() => setLen({ min: Math.min(20, len.min + 1), max: Math.min(21, len.max + 1) })}
        />
      </section>
      </div>

      <div className="lv-actionbar lv-actionbar--stack">
        <button type="button" className="sdw-btn sdw-btn--primary sdw-btn--lg sdw-btn--block" onClick={submit}>
          {editId ? "Save and re-rank" : "Find my best windows"}
        </button>
        <Link className="sdw-composer sdw-glass lv-add__chat" href="/trips/new/chat" style={{ height: 44, color: "var(--ink-muted)", font: "400 14px/20px var(--font-sans)" }}>
          <Icon name="message-circle" />
          <span style={{ flex: 1 }}>Or just tell me, e.g. &ldquo;a week of skiing in Feb&rdquo;</span>
        </Link>
      </div>
      {toast.node}
    </div>
  );
}
