"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { hueFor, toISO } from "@/lib/domain";
import type { Activity, Trip } from "@/lib/data/types";
import { ACTIVITY_HUE, ACTIVITY_ICON } from "@/lib/data/repo";
import { goalsOf, MAX_GOALS } from "@/lib/data/goals";
import { loadPlaces, pick, picksOf, placeFor, searchPlaces, type Destination, type PlaceIndex } from "@/lib/data/place-search";
import { airportsFor, findPlace, PLACES } from "@/lib/data/places";
import { searchPoints } from "@/lib/data/metros";
import { bestMonths, monthScores, noSeason } from "@/lib/data/season";
import { draftTrip, MAX_LENGTH, MIN_LENGTH, monthsHint, seasonHint, type DraftResult } from "@/lib/data/trip-draft";
import { MAX_AIRPORTS } from "@/lib/intake/check";
import { usePeople } from "@/lib/people-store";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { headLabel, WhoPicker } from "@/components/leave/people";
import { PlaceResultList } from "@/components/leave/place-results";
import { TripGate } from "@/components/leave/trip-gate";
import { Banner, Doodle, Icon, Segmented, IconButton, TopBar } from "@/components/ui";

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
  dest?: Destination;
  /** Typed into the search to start with. */
  query?: string;
  /** Who else is going, by id. */
  people?: string[];
  /** The main one first. */
  goals: Activity[];
  when?: "best" | "months";
  months?: number[];
  min: number;
  max: number;
}

/** New trip, or ?edit=<id> to change a saved one (waits for it to load). `dest` is a country or city by name. */
export function AddTripPage({ editId, dest, preset }: { editId?: string; dest: string; preset: Omit<Initial, "dest" | "query"> }) {
  if (editId) return <TripGate id={editId}>{(trip) => <AddTripForm key={trip.id} initial={fromTrip(trip)} editId={trip.id} />}</TripGate>;
  const known = findPlace(dest);
  return (
    <AddTripForm initial={{
      ...preset,
      query: known ? undefined : dest,
      dest: known && { countryCode: known.place.countryCode, codes: airportsFor(known.place, known.preselect), via: known.name === known.place.name ? known.name : undefined },
    }} />
  );
}

/** The form as it was filled in, rebuilt from a saved trip. */
function fromTrip(t: Trip): Initial {
  const best = bestMonths(goalsOf(t), t.airports);
  const sameMonths = !!t.months && !!best && t.months.length === best.length && t.months.every((m) => best.includes(m));
  return {
    dest: { countryCode: t.countryCode, codes: t.airports, name: t.name, localName: t.localName },
    people: t.people,
    goals: goalsOf(t),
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
  const [query, setQuery] = useState(initial.query ?? "");
  const [searching, setSearching] = useState(!!initial.query);
  const [index, setIndex] = useState<PlaceIndex>();
  const search = useRef<HTMLInputElement>(null);
  const { settings } = useSettings();
  const place = dest && placeFor(dest, index);
  const { others, status: peopleStatus } = usePeople();
  const [going, setGoing] = useState<string[]>(initial.people ?? []);
  const people = others.filter((p) => going.includes(p.id));
  const [goals, setGoals] = useState<Activity[]>(initial.goals);
  const [when, setWhen] = useState<"best" | "months">(initial.when ?? "best");
  const [months, setMonths] = useState<number[]>(initial.months ?? []);
  const [len, setLen] = useState({ min: initial.min, max: initial.max });
  const [problem, setProblem] = useState<Extract<DraftResult, { ok: false }>>();
  const [saving, setSaving] = useState(false);
  const today = useMemo(() => toISO(new Date()), []);

  // The place names, also for the chips of a saved trip. If they can't load, opening the search tries again.
  useEffect(() => {
    if (!index) loadPlaces().then(setIndex, () => setProblem(searching ? { ok: false, field: "dest", error: "Couldn't load the list of places. Check your connection." } : undefined));
  }, [index, searching]);
  const results = useMemo(() => index && searchPlaces(index, query, settings.homeAirport), [index, query, settings.homeAirport]);

  const hue = dest ? hueFor(dest.countryCode) : "stone";
  const best = dest && bestMonths(goals, dest.codes);
  // Without season data only months can be picked. `when` stays, so the next place or goal with data shows its best season again.
  const mode = dest && goals.length > 0 && !best ? "months" : when;
  const scores = dest && monthScores(goals, dest.codes);
  const hint = place ? seasonHint(place.place, goals, len.max, today, people, len.min) : undefined;
  const pickedHint = place && goals.length > 0 && !best ? noSeason(goals, place.place)
    : monthsHint(months, len.max, today, people, len.min) ?? (scores && "The longer the bar, the better the month.");

  const toggleGoal = (g: Activity) => {
    setGoals((gs) => (gs.includes(g) ? gs.filter((x) => x !== g) : [...gs, g]));
    setProblem(undefined);
  };
  const onDest = (next: Destination | undefined) => {
    if (next && searchPoints(next.codes).length > MAX_AIRPORTS && next.codes.length > (dest?.codes.length ?? 0)) {
      setProblem({ ok: false, field: "dest", error: `I can compare up to ${MAX_AIRPORTS} places in one trip.` });
      return;
    }
    setDest(next);
    setProblem(undefined);
  };
  const stopSearching = () => {
    setSearching(false);
    setQuery("");
    setProblem(undefined);
    search.current?.blur();
  };
  const onWhen = (w: "best" | "months") => {
    setWhen(w);
    setProblem(undefined);
    // Start from the best-season months when there are some, so picking is a tweak rather than a blank.
    if (w === "months" && months.length === 0 && best) setMonths(best);
  };
  const toggleMonth = (m: number) => {
    setWhen("months");
    setMonths((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]));
    setProblem(undefined);
  };

  const submit = async () => {
    if (!place) {
      setProblem({ ok: false, field: "dest", error: "Where to? Pick a country, city or airport." });
      search.current?.focus();
      return;
    }
    const [activity, ...alsoFor] = goals;
    if (!activity) {
      setProblem({ ok: false, field: "activity", error: "What's it for? Pick at least one." });
      return;
    }
    // Saving now would quietly take them off the trip.
    if (going.length > 0 && peopleStatus !== "ready") {
      setProblem({ ok: false, field: "people", error: "Couldn't load the people you travel with. Try again in a moment." });
      return;
    }
    const r = draftTrip({ dest: place.name, place: place.place, picked: place.place.cities.map((c) => c.label), people, activity, alsoFor, when: mode, months, min: len.min, max: len.max }, today);
    if (!r.ok) {
      setProblem(r);
      // Its best season can't be searched yet: open the month picker, keeping the message that says why.
      if (r.field === "months" && mode === "best") setWhen("months");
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

  // Something typed but not found goes along to the chat.
  const chat = query.trim() && !results?.cities.length ? `/trips/new/chat?q=${encodeURIComponent(query.trim())}` : "/trips/new/chat";

  return (
    // One screen: top bar and actions stay put; the form between them is sized to fit and scrolls only if it can't.
    <div className="lv-page lv-fit lv-add">
      <TopBar
        back={{ href: editId ? `/trips/${editId}` : "/", label: "Cancel", chevron: false }}
        title={editId ? "Edit trip" : "New trip"}
        right={editId ? undefined : <Link className="sdw-topbar__link" href={chat}>Use chat</Link>}
      />

      <div className="lv-fit__body lv-add__body" data-searching={searching || undefined}>
      <section className="lv-add__sec">
        <h1 className="display-l lv-add__title" style={{ margin: 0 }}>Where to?</h1>
        <div className="sdw-search">
          <Icon name="search" />
          <label htmlFor="dest" className="sdw-sr">Destination</label>
          <input ref={search} id="dest" className="sdw-input" value={query} autoComplete="off" autoCorrect="off" enterKeyHint="search"
            onFocus={() => setSearching(true)} onChange={(e) => { setQuery(e.target.value); setProblem(undefined); }}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") stopSearching(); }}
            aria-invalid={problem?.field === "dest" || undefined} placeholder={dest ? "Add or change places" : "Country, city or airport"}
            style={{ background: "var(--surface)", borderColor: "var(--line-strong)" }} />
        </div>
        {dest && (
          <div className="sdw-row lv-chiprow" role="group" aria-label="Flying to">
            {picksOf(dest.codes, index).map((p) => (
              <span key={p.label} className="sdw-chip sdw-chip--remove" style={{ height: 32, background: `var(--sticker-${hue}-fill)`, color: `var(--sticker-${hue}-ink)` }}>
                {p.label}
                <button type="button" aria-label={`Remove ${p.label}`} onClick={() => {
                  const codes = dest.codes.filter((c) => !p.codes.includes(c));
                  onDest(codes.length ? { ...dest, codes, name: undefined } : undefined);
                }}>
                  <Icon name="x" size="sm" />
                </button>
              </span>
            ))}
          </div>
        )}
        {searching && (!query.trim() ? (
          <PlaceResultList key="countries" results={{ countries: PLACES.map((p) => p.name), cities: [], more: 0 }} query="" picked={[]} onCountry={setQuery} onPick={() => {}} />
        ) : results && (results.countries.length || results.cities.length ? (
          <PlaceResultList key={query} results={results} query={query} picked={dest?.codes ?? []} onCountry={setQuery}
            onPick={(city, code) => onDest(pick(dest, city, code, results.heading))} />
        ) : (
          <p className="caption sdw-muted" style={{ margin: 0 }} role="status">
            No airport matches that. For a region or an idea, like &ldquo;somewhere warm&rdquo;, <Link href={chat} style={{ color: "var(--ink)", textDecoration: "underline", textUnderlineOffset: 3 }}>ask in the chat</Link>.
          </p>
        )))}
      </section>

      {!searching && <>
      <section className="lv-add__sec">
        <div className="lv-add__row">
          <h2 className="title" style={{ margin: 0 }}>Who&apos;s going?</h2>
          <span className="caption sdw-muted" aria-live="polite">{headLabel(people.length)}</span>
        </div>
        <WhoPicker value={going} onChange={(ids) => { setGoing(ids); setProblem(undefined); }} />
      </section>

      <section className="lv-add__sec">
        <div className="lv-add__row">
          <h2 className="title" style={{ margin: 0 }}>What for?</h2>
          <span className="caption sdw-muted">Pick up to {MAX_GOALS}</span>
        </div>
        <div className="lv-goals" role="group" aria-label="Trip goals">
          {GOALS.map((g) => (
            <button key={g.id} type="button" className="lv-goal" aria-pressed={goals.includes(g.id)} onClick={() => toggleGoal(g.id)}
              disabled={goals.length >= MAX_GOALS && !goals.includes(g.id)}
              style={{ background: `var(--sticker-${ACTIVITY_HUE[g.id]}-fill)`, color: `var(--sticker-${ACTIVITY_HUE[g.id]}-ink)` }}>
              <Doodle name={g.doodle} size={42} className="lv-goal__art" style={{ backgroundColor: "currentColor" }} />
              <span>{g.label}</span>
              {goals.includes(g.id) && <span className="lv-goal__check"><Icon name="check" size="sm" /></span>}
            </button>
          ))}
        </div>
      </section>

      <section className="lv-add__sec">
        <div className="lv-add__row">
          <h2 className="title" style={{ margin: 0 }}>When?</h2>
          <Segmented label="When" value={mode} onChange={onWhen}
            options={[{ value: "best", label: "Best season" }, { value: "months", label: "Pick months" }]} />
        </div>
        <div className="lv-whenbox" data-mode={mode}>
          {mode === "best" ? (
            <Banner kind="info" icon={goals.length ? ACTIVITY_ICON[goals[0]] : "calendar"}>
              {hint ?? (!goals.length ? `Pick ${dest ? "" : "a place and "}what it's for to see the best months.` : "Pick a place to see its best months.")}
            </Banner>
          ) : (
            <>
              <div className="lv-months" role="group" aria-label="Departure months">
                {MONTHS.map((mo, i) => (
                  <button key={mo} type="button" className="sdw-seg__item" aria-pressed={months.includes(i + 1)} onClick={() => toggleMonth(i + 1)}>
                    {mo}
                    {scores && <MonthBar fit={scores[i] / Math.max(...scores)} />}
                  </button>
                ))}
              </div>
              <p className="lv-whenbox__note" aria-live="polite">{pickedHint}</p>
            </>
          )}
        </div>
      </section>

      <section className="lv-add__sec">
        <div className="lv-add__row">
          <h2 className="title" style={{ margin: 0 }}>How long?</h2>
          <span className="caption sdw-muted">Includes both travel days</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {/* Each end moves on its own; past the other, it takes it along. */}
          <LengthStep label="Shortest" days={len.min} onChange={(min) => setLen({ min, max: Math.max(min, len.max) })} />
          <LengthStep label="Longest" days={len.max} onChange={(max) => setLen({ min: Math.min(len.min, max), max })} />
        </div>
      </section>
      </>}
      </div>

      <div className="lv-actionbar lv-actionbar--stack">
        {problem && <p className="lv-add__error" role="alert">{problem.error}</p>}
        {searching ? (
          <button type="button" className="sdw-btn sdw-btn--primary sdw-btn--lg sdw-btn--block" onClick={stopSearching}>{dest ? "Done" : "Pick a place"}</button>
        ) : <button type="button" className="sdw-btn sdw-btn--primary sdw-btn--lg sdw-btn--block" onClick={submit} disabled={saving} aria-busy={saving}>
          {saving ? "Saving…" : editId ? "Save and re-rank" : "Find my best dates"}
        </button>}
        {!editId && !dest && !searching && <Link className="sdw-composer sdw-glass lv-add__chat" href="/trips/new/chat" style={{ height: 44, color: "var(--ink-muted)", font: "400 14px/20px var(--font-sans)" }}>
          <Icon name="message-circle" />
          <span style={{ flex: 1 }}>Or just tell me, e.g. &ldquo;a week of skiing in Feb&rdquo;</span>
        </Link>}
      </div>
    </div>
  );
}

function LengthStep({ label, days, onChange }: { label: string; days: number; onChange: (days: number) => void }) {
  return (
    <div className="lv-length" role="group" aria-label={`${label} trip`}>
      <IconButton icon="minus" label={`${label}: a day less`} small disabled={days <= MIN_LENGTH} onClick={() => onChange(days - 1)} />
      <output aria-live="polite"><small>{label}</small>{days} days</output>
      <IconButton icon="plus" label={`${label}: a day more`} small disabled={days >= MAX_LENGTH} onClick={() => onChange(days + 1)} />
    </div>
  );
}

/** How a month compares with the place's best one, 0–1. */
function MonthBar({ fit }: { fit: number }) {
  return (
    <>
      <span className="lv-months__bar" aria-hidden="true"><i style={{ width: `${Math.round(fit * 100)}%` }} /></span>
      <span className="sdw-sr">{fit >= 0.75 ? ", in season" : fit >= 0.25 ? ", edge of season" : ", out of season"}</span>
    </>
  );
}
