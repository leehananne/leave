"use client";

import { useState, type ReactNode } from "react";
import { fmtRange, nameList, num } from "@/lib/domain";
import { ACTIVITIES, MAX_GOALS } from "@/lib/data/goals";
import { ACTIVITY_LABEL } from "@/lib/data/repo";
import { searchPoints } from "@/lib/data/metros";
import { PLACES } from "@/lib/data/places";
import { monthsLabel } from "@/lib/data/trip-draft";
import type { Activity, Trip } from "@/lib/data/types";
import { matchPeople, MAX_AIRPORTS, mentionName, type Missing, type TripCheck } from "@/lib/intake/check";
import type { TripSoFar } from "@/lib/intake/intake";
import { usePeople } from "@/lib/people-store";
import { AvatarStack, WhoPicker } from "./people";

type Line = "who" | "activity" | "airports" | "when" | "length" | "flights";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LENGTHS = [[3, 4], [5, 6], [7, 9], [10, 12]];
const CABIN: Record<Trip["cabin"], string | undefined> = { economy: undefined, premium: "Premium economy", business: "Business" };
const TO_CONTINUE: Record<Missing, string> = { place: "a place", activity: "what it's for", airports: "an airport", when: "months", length: "days away" };

const daysAway = (min: number, max: number) => (min === max ? `${min} days` : `${min} to ${max} days`);
const stopsLabel = (n: number) => (n === 0 ? "Direct only" : `Up to ${n} stop${n > 1 ? "s" : ""}`);
const activityLabel = (a: Activity) => (a === "city" ? "Wandering" : ACTIVITY_LABEL[a]);

/**
 * The trip the chat has worked out, a line per detail (R1, D-020). Tapping a line opens its choices in place; the chat
 * picks up from whatever's here. Until it's complete, the first line still missing is open.
 */
export function TripSummaryCard({ trip, check, maxStops, onChange, error, busy, saving, onSave }: {
  trip: TripSoFar; check: TripCheck; maxStops: number; onChange: (t: TripSoFar) => void; error?: string; busy: boolean; saving: boolean; onSave: () => void;
}) {
  const { me, others } = usePeople();
  const [picked, setPicked] = useState<Line | null>();
  const [dropped, setDropped] = useState<TripSoFar["airports"]>([]);
  const missing = check.state === "incomplete" ? check.missing : undefined;
  const open = picked === undefined ? (missing === "place" ? undefined : missing) : picked;

  const set = (t: Partial<TripSoFar>) => onChange({ ...trip, ...t });
  const party = matchPeople(trip.people, others);
  const saved = party.flatMap(({ person }) => person ?? []);
  const newcomers = party.filter(({ person }) => !person).map(({ mention }) => mention);
  const count = 1 + trip.people.length;

  const listed = PLACES.find((p) => p.countryCode === trip.countryCode)?.cities.flatMap((c) => c.codes.map((code) => ({ city: c.label, code }))) ?? [];
  const airports = [...listed, ...[...trip.airports, ...dropped].filter((a) => !listed.some((l) => l.code === a.code)).sort((a, b) => a.code.localeCompare(b.code))]
    .filter((a, i, all) => all.findIndex((b) => b.code === a.code) === i);
  const stops = trip.maxStops ?? maxStops;
  // In the order they come up from today, once they've been worked out.
  const months = check.state === "ready" ? check.draft.months : [...trip.months].sort((a, b) => a - b);

  /** `stay` keeps the line open, for the ones where several can be picked. */
  const pill = (label: string, on: boolean, pick: () => void, { stay, off }: { stay?: Line; off?: boolean } = {}) => (
    <button key={label} type="button" className="lv-option" aria-pressed={on} disabled={busy || off} onClick={() => { if (stay) setPicked(stay); pick(); }}>{label}</button>
  );

  const lines: { id: Line; label: string; value: ReactNode; edit: ReactNode }[] = [
    {
      id: "who", label: "Who",
      value: (
        <span className="lv-trip__who">
          <AvatarStack people={[me, ...saved]} max={3} />
          {count > 3 ? `${count} people` : ["You", ...saved.map((p) => nameList([p])), ...newcomers.map(mentionName)].join(", ")}
        </span>
      ),
      edit: (
        <>
          <WhoPicker compact value={saved.map((p) => p.id)} onChange={(ids) => {
            setPicked("who");
            // Someone just added isn't in `others` yet; the id is enough to match them on the next render.
            set({ people: [...ids.map((id) => {
              const p = others.find((o) => o.id === id);
              return { id, name: p?.name ?? null, ageGroup: p?.ageGroup ?? ("adult" as const) };
            }), ...newcomers] });
          }} />
          {newcomers.map((m, i) => (
            <button key={i} type="button" className="lv-option" disabled={busy} onClick={() => { setPicked("who"); set({ people: trip.people.filter((p) => p !== m) }); }}>
              Remove {mentionName(m)}
            </button>
          ))}
        </>
      ),
    },
    {
      id: "activity", label: "For", value: trip.activities.map(activityLabel).join(", "),
      edit: ACTIVITIES.map((a) => {
        const on = trip.activities.includes(a);
        return pill(activityLabel(a), on, () => set({ activities: on ? trip.activities.filter((x) => x !== a) : [...trip.activities, a] }),
          { stay: "activity", off: !on && trip.activities.length >= MAX_GOALS });
      }),
    },
    {
      id: "airports", label: "Fly into", value: trip.airports.map((a) => a.code).join(", "),
      edit: airports.map((a) => {
        const on = trip.airports.some((x) => x.code === a.code);
        return pill(`${a.city} ${a.code}`, on, () => {
          if (on) setDropped([...dropped, a]);
          set({ airports: on ? trip.airports.filter((x) => x.code !== a.code) : [...trip.airports, a] });
        }, { stay: "airports", off: !on && searchPoints([...trip.airports, a].map((x) => x.code)).length > MAX_AIRPORTS });
      }),
    },
    {
      id: "when", label: "When", value: trip.dates ? fmtRange(trip.dates.from, trip.dates.to, true) : monthsLabel(months),
      edit: MONTHS.map((mo, i) => {
        const on = !trip.dates && trip.months.includes(i + 1);
        return pill(mo, on, () => set({ dates: null, months: on ? trip.months.filter((m) => m !== i + 1) : [...(trip.dates ? [] : trip.months), i + 1] }), { stay: "when" });
      }),
    },
    {
      id: "length", label: "Days away",
      value: trip.minDays != null && trip.maxDays != null && `${daysAway(trip.minDays, trip.maxDays)}${trip.maxLeave != null ? `, up to ${num(trip.maxLeave)} leave` : ""}`,
      edit: (
        <>
          {LENGTHS.map(([min, max]) => pill(daysAway(min, max), trip.minDays === min && trip.maxDays === max, () => set({ minDays: min, maxDays: max })))}
          {trip.maxLeave != null && pill("No leave limit", false, () => set({ maxLeave: null }))}
        </>
      ),
    },
    {
      id: "flights", label: "Flights", value: [trip.cabin && CABIN[trip.cabin], stopsLabel(stops)].filter(Boolean).join(", "),
      edit: [0, 1, 2].map((n) => pill(stopsLabel(n), stops === n, () => set({ maxStops: n }))),
    },
  ];

  return (
    <section className="lv-trip" aria-labelledby="summary-title">
      <div className="lv-trip__head">
        <h2 className="title" id="summary-title" style={{ margin: 0 }}>{trip.name}</h2>
        <span className="caption sdw-muted">Tap a line to change it</span>
      </div>
      {lines.map(({ id, label, value, edit }) => (
        <div key={id} className="lv-trip__line" data-open={open === id || undefined}>
          <button type="button" className="lv-trip__row" aria-expanded={open === id} disabled={busy} onClick={() => setPicked(open === id ? null : id)}>
            <span>{label}</span>
            {value ? <span>{value}</span> : <span style={{ color: "var(--high-fg)" }}>Not set yet</span>}
            <span className="lv-trip__do">{open === id ? "Done" : value ? "Edit" : "Add"}</span>
          </button>
          {open === id && <div className="lv-trip__edit" role="group" aria-label={label}>{edit}</div>}
        </div>
      ))}
      <div className="lv-trip__foot">
        {newcomers.length > 0 && <p className="caption sdw-muted" style={{ margin: 0 }}>{newcomers.map(mentionName).join(" and ")} will be saved for your next trips too.</p>}
        {error && <p className="lv-add__error" role="alert">{error}</p>}
        <button type="button" className="sdw-btn sdw-btn--primary sdw-btn--block" onClick={onSave} disabled={busy || check.state !== "ready"} aria-busy={saving}>
          {saving ? "Saving…" : missing ? `Add ${TO_CONTINUE[missing]} to continue` : "Save and find dates"}
        </button>
      </div>
    </section>
  );
}
