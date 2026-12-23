"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useState } from "react";
import { hueFor, toISO } from "@/lib/domain";
import type { Activity, Trip } from "@/lib/data/types";
import { ACTIVITY_HUE, ACTIVITY_ICON } from "@/lib/data/repo";
import { bestSeason, citiesFor, findPlace, placeOf, type Place } from "@/lib/data/places";
import { draftTrip, MAX_LENGTH, MIN_LENGTH, monthsHint, seasonHint, type DraftResult } from "@/lib/data/trip-draft";
import { usePeople } from "@/lib/people-store";
import { useTripStore } from "@/lib/trips-store";
import { headLabel, WhoPicker } from "@/components/leave/people";
import { TripGate } from "@/components/leave/trip-gate";
import { Banner, Doodle, Icon, Segmented, Stepper, TopBar } from "@/components/ui";

const GOALS: { id: Activity; label: string; doodle: string }[] = [
  { id: "foliage", label: "Foliage", doodle: "leaf" },
  { id: "skiing", label: "Skiing", doodle: "snowman" },
  { id: "beach", label: "Beach", doodle: "waves" },
  { id: "food", label: "Food", doodle: "cutlery" },
  { id: "city", label: "Wander", doodle: "balloon" },
  { id: "hiking", label: "Hiking", doodle: "mountain" },
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface Initial {
  dest: string;
  /** The saved trip's place, when it isn't in the built-in list (added in the chat). */
  place?: Place;
  picked?: string[];
  /** Who else is going, by id. */
  people?: string[];
  goal: Activity;
  when?: "best" | "months";
  months?: number[];
  min: number;
  max: number;
}

/** New trip, or ?edit=<id> to change a saved one (waits for it to load). */
export function AddTripPage({ editId, preset }: { editId?: string; preset: Initial }) {
  if (!editId) return <AddTripForm initial={preset} />;
  return <TripGate id={editId}>{(trip) => <AddTripForm key={trip.id} initial={fromTrip(trip)} editId={trip.id} />}</TripGate>;
}

/** The form as it was filled in, rebuilt from a saved trip. */
function fromTrip(t: Trip): Initial {
  const known = findPlace(t.name);
  // In the list by name, but the chat may have picked airports the list doesn't have.
  const listed = known && known.place.countryCode === t.countryCode ? citiesFor(known.place, t.airports) : [];
  const covered = known ? known.place.cities.filter((c) => listed.includes(c.label)).flatMap((c) => c.codes) : [];
  const place = t.airports.every((a) => covered.includes(a)) ? undefined : placeOf(t);
  const best = bestSeason(t.activity, t.countryCode)?.months;
  const sameMonths = !!t.months && !!best && t.months.length === best.length && t.months.every((m) => best.includes(m));
  return {
    dest: t.name,
    place,
    picked: place ? place.cities.map((c) => c.label) : listed,
    people: t.people,
    goal: t.activity,
    when: t.months && !sameMonths ? "months" : "best",
    months: t.months,
    min: Math.min(...t.lengths),
    max: Math.max(...t.lengths),
  };
}

/** Screen 2a · Add trip — tiles first, with chat as the fallback. */
function AddTripForm({ initial, editId }: { initial: Initial; editId?: string }) {
  const router = useRouter();
  const { save } = useTripStore();
  const [dest, setDest] = useState(initial.dest);
  // Until the destination is retyped, a trip from outside the list keeps its own place.
  const own = initial.place && dest === initial.dest ? initial.place : undefined;
  const match = own ? { place: own, name: dest, preselect: own.cities.map((c) => c.label) } : findPlace(dest);
  const [picked, setPicked] = useState<string[]>(initial.picked ?? match?.preselect ?? []);
  const { others, status: peopleStatus } = usePeople();
  const [going, setGoing] = useState<string[]>(initial.people ?? []);
  const people = others.filter((p) => going.includes(p.id));
  const [goal, setGoal] = useState<Activity>(initial.goal);
  const [when, setWhen] = useState<"best" | "months">(initial.when ?? "best");
  const [months, setMonths] = useState<number[]>(initial.months ?? []);
  const [len, setLen] = useState({ min: initial.min, max: initial.max });
  const [problem, setProblem] = useState<Extract<DraftResult, { ok: false }>>();
  const [saving, setSaving] = useState(false);
  const today = useMemo(() => toISO(new Date()), []);

  const hue = match ? hueFor(match.place.countryCode) : "stone";
  const hint = match ? seasonHint(match.place, goal, len.max, today, people, len.min) : undefined;
  const pickedHint = monthsHint(months, len.max, today, people, len.min);

  const onDest = (v: string) => {
    setDest(v);
    setPicked((initial.place && v === initial.dest ? initial.picked : findPlace(v)?.preselect) ?? []);
    setProblem(undefined);
  };
  const onWhen = (w: "best" | "months") => {
    setWhen(w);
    setProblem(undefined);
    // Start from the best-season months when there are some, so picking is a tweak rather than a blank.
    if (w === "months" && months.length === 0 && match) setMonths(bestSeason(goal, match.place.countryCode)?.months ?? []);
  };
  const toggleMonth = (m: number) => {
    setMonths((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]));
    setProblem(undefined);
  };

  const submit = async () => {
    // Saving now would quietly take them off the trip.
    if (going.length > 0 && peopleStatus !== "ready") {
      setProblem({ ok: false, field: "people", error: "Couldn't load the people you travel with. Try again in a moment." });
      return;
    }
    const r = draftTrip({ dest, place: own, picked, people, activity: goal, when, months, min: len.min, max: len.max }, today);
    if (!r.ok) {
      setProblem(r);
      // No season data: open the month picker, keeping the message that says why.
      if (r.field === "months" && when === "best") setWhen("months");
      if (r.field === "dest") document.getElementById("dest")?.focus();
      return;
    }
    setSaving(true);
    const res = await save(r.draft, editId);
    if (!res.ok) {
      setSaving(false);
      setProblem({ ok: false, field: "dest", error: res.error });
      return;
    }
    router.push(editId ? `/trips/${res.id}` : `/trips/${res.id}/finding`);
  };

  return (
    // One screen: top bar and actions stay put; the form between them is sized to fit and scrolls only if it can't.
    <div className="lv-page lv-fit lv-add">
      <TopBar
        back={{ href: editId ? `/trips/${editId}` : "/", label: "Cancel", chevron: false }}
        title={editId ? "Edit trip" : "New trip"}
        right={editId ? undefined : <Link className="sdw-topbar__link" href="/trips/new/chat">Use chat</Link>}
      />

      <div className="lv-fit__body lv-add__body">
      <section className="lv-add__sec">
        <h1 className="display-l lv-add__title" style={{ margin: 0 }}>Where to?</h1>
        <div className="sdw-search">
          <Icon name="search" />
          <label htmlFor="dest" className="sdw-sr">Destination</label>
          <input id="dest" className="sdw-input" value={dest} onChange={(e) => onDest(e.target.value)} autoComplete="off"
            aria-invalid={problem?.field === "dest" || undefined} aria-describedby="dest-note"
            placeholder="Country or city, e.g. Japan or Seoul" style={{ background: "var(--surface)", borderColor: "var(--line-strong)" }} />
        </div>
        {match ? (
          <div className="sdw-row lv-chiprow" role="group" aria-label={`Airports in ${match.place.name}`}>
            {match.place.cities.map((o) => picked.includes(o.label) ? (
              <span key={o.label} className="sdw-chip sdw-chip--remove" style={{ height: 32, background: `var(--sticker-${hue}-fill)`, color: `var(--sticker-${hue}-ink)` }}>
                {o.label === o.codes[0] ? o.label : `${o.label} · ${o.codes.join(" ")}`}
                <button type="button" aria-label={`Remove ${o.label}`} onClick={() => setPicked(picked.filter((p) => p !== o.label))}>
                  <Icon name="x" size="sm" />
                </button>
              </span>
            ) : (
              <button key={o.label} type="button" className="sdw-chip sdw-chip--outline" style={{ height: 32 }}
                onClick={() => { setPicked([...picked, o.label]); setProblem(undefined); }}>
                <Icon name="plus" size="sm" />{o.label}
              </button>
            ))}
          </div>
        ) : dest.trim() ? (
          <p id="dest-note" className="caption sdw-muted" style={{ margin: 0 }}>Not in my list yet. Try a country or city, or use chat.</p>
        ) : null}
      </section>

      <section className="lv-add__sec">
        <div className="lv-add__row">
          <h2 className="title" style={{ margin: 0 }}>Who&apos;s going?</h2>
          <span className="caption sdw-muted" aria-live="polite">{headLabel(people.length)}</span>
        </div>
        <WhoPicker value={going} onChange={(ids) => { setGoing(ids); setProblem(undefined); }} />
      </section>

      <section className="lv-add__sec">
        <h2 className="title" style={{ margin: 0 }}>What for?</h2>
        <div className="lv-goals" role="group" aria-label="Trip goal">
          {GOALS.map((g) => (
            <button key={g.id} type="button" className="lv-goal" aria-pressed={goal === g.id} onClick={() => { setGoal(g.id); setProblem(undefined); }}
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
          <Segmented label="When" value={when} onChange={onWhen}
            options={[{ value: "best", label: "Best season" }, { value: "months", label: "Pick months" }]} />
        </div>
        {when === "best" ? (
          <Banner kind="info" icon={ACTIVITY_ICON[goal]}>
            {hint ?? (match
              ? `I don't have season data for this in ${match.place.name} yet, so pick the months you'd go.`
              : "Pick a destination and I'll suggest the months that suit this best.")}
          </Banner>
        ) : (
          <>
            <div className="lv-months" role="group" aria-label="Departure months">
              {MONTHS.map((mo, i) => (
                <button key={mo} type="button" className="sdw-seg__item" aria-pressed={months.includes(i + 1)} onClick={() => toggleMonth(i + 1)}>
                  {mo}
                </button>
              ))}
            </div>
            {pickedHint && <p className="caption sdw-muted" style={{ margin: 0 }} aria-live="polite">{pickedHint}</p>}
          </>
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
          onLess={() => setLen({ min: Math.max(MIN_LENGTH, len.min - 1), max: Math.max(MIN_LENGTH + 1, len.max - 1) })}
          onMore={() => setLen({ min: Math.min(MAX_LENGTH - 1, len.min + 1), max: Math.min(MAX_LENGTH, len.max + 1) })}
        />
      </section>
      </div>

      <div className="lv-actionbar lv-actionbar--stack">
        {problem && <p className="lv-add__error" role="alert">{problem.error}</p>}
        <button type="button" className="sdw-btn sdw-btn--primary sdw-btn--lg sdw-btn--block" onClick={submit} disabled={saving} aria-busy={saving}>
          {saving ? "Saving…" : editId ? "Save and re-rank" : "Find my best windows"}
        </button>
        {!editId && <Link className="sdw-composer sdw-glass lv-add__chat" href="/trips/new/chat" style={{ height: 44, color: "var(--ink-muted)", font: "400 14px/20px var(--font-sans)" }}>
          <Icon name="message-circle" />
          <span style={{ flex: 1 }}>Or just tell me, e.g. &ldquo;a week of skiing in Feb&rdquo;</span>
        </Link>}
      </div>
    </div>
  );
}
