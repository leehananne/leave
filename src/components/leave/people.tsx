"use client";

import { useState, type CSSProperties } from "react";
import {
  AGE_GROUP, AGE_GROUPS, defaultPreferences, EXTRAS, HAIRS, letterPicture, nextHue, personName, PREFERENCE, preferencesFor,
  type AgeGroup, type Extra, type Hair, type Person, type Picture, type Preference,
} from "@/lib/domain";
import { HUES } from "@/lib/domain/hue";
import { usePeople } from "@/lib/people-store";
import type { PersonInput } from "@/lib/supabase/people-db";
import { Button, Icon, Segmented, Sheet } from "@/components/ui";
import { EXTRA_PATH, FEATURES, HAIR_PATH, JAW } from "./faces";

/* ---------- Pictures ---------- */

/** A doodle face in the current colour. `blank` leaves out the eyes and mouth, to show a hairstyle on its own. */
export function Face({ hair, extras = [], blank }: { hair: Hair; extras?: Extra[]; blank?: boolean }) {
  return (
    <svg viewBox="14 12 132 132" fill="none" stroke="currentColor" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" overflow="visible" aria-hidden="true">
      <path d={JAW} />
      {!blank && <path d={FEATURES} />}
      <path d={HAIR_PATH[hair]} />
      {extras.map((e) => <path key={e} d={EXTRA_PATH[e]} strokeWidth={e === "freckles" ? 5 : undefined} />)}
    </svg>
  );
}

const hueStyle = (hue: string): CSSProperties => ({ background: `var(--sticker-${hue}-fill)`, color: `var(--sticker-${hue}-ink)` });

type Pictured = Pick<Person, "isMe" | "name" | "ageGroup" | "picture">;

/** Someone's picture: their doodle, or their initial. Decorative: their name is always next to it or in the label. */
export function Avatar({ person, size, off }: { person: Pictured; size?: "sm" | "row" | "lg" | "xl"; off?: boolean }) {
  const { style, hue, hair, extras } = person.picture;
  return (
    <span className={`lv-av${size ? ` lv-av--${size}` : ""}${off ? " lv-av--off" : ""}`} aria-hidden="true" style={off ? undefined : hueStyle(hue)}>
      {style === "doodle" ? <Face hair={hair} extras={extras} /> : Array.from(personName(person))[0]?.toUpperCase()}
    </span>
  );
}

/** Overlapping pictures; past `max`, the last one counts the rest. */
export function AvatarStack({ people, max = 5 }: { people: Person[]; max?: number }) {
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  return (
    <span className="lv-avs" aria-hidden="true">
      {shown.map((p) => <Avatar key={p.id} person={p} size="sm" />)}
      {shown.length < people.length && <span className="lv-av lv-av--sm lv-av--more">+{people.length - shown.length}</span>}
    </span>
  );
}

/* ---------- Who's going ---------- */

/** Pictures to tap onto a trip. The person themselves always goes. Adding someone saves them and puts them on the trip. */
export function WhoPicker({ value, onChange, compact }: { value: string[]; onChange: (ids: string[]) => void; compact?: boolean }) {
  const { me, others, status, retry } = usePeople();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className={`lv-whos${compact ? " lv-whos--compact" : ""}`} role="group" aria-label="People on this trip">
        <span className="lv-who" data-on="true">
          <Avatar person={me} />
          <span>You</span>
          <span className="lv-who__tick"><Icon name="check" size="sm" /></span>
        </span>
        {others.map((p) => {
          const on = value.includes(p.id);
          return (
            <button key={p.id} type="button" className="lv-who" aria-pressed={on} data-on={on || undefined}
              onClick={() => onChange(on ? value.filter((id) => id !== p.id) : [...value, p.id])}>
              <Avatar person={p} off={!on} />
              <span>{personName(p)}</span>
              {on && <span className="lv-who__tick"><Icon name="check" size="sm" /></span>}
            </button>
          );
        })}
        {status === "error" ? (
          <button type="button" className="lv-who" onClick={retry}>
            <span className="lv-av lv-av--add"><Icon name="refresh-cw" /></span>
            <span>Try again</span>
          </button>
        ) : (
          <button type="button" className="lv-who" onClick={() => setAdding(true)} disabled={status === "loading"}>
            <span className="lv-av lv-av--add"><Icon name="plus" /></span>
            <span>Add<span className="sdw-sr"> someone</span></span>
          </button>
        )}
      </div>
      {status === "error" && <p className="caption sdw-muted" style={{ margin: 0 }}>Couldn&apos;t load the people you travel with.</p>}
      {adding && <PersonSheet onClose={() => setAdding(false)} onSaved={(p) => onChange([...value, p.id])} />}
    </>
  );
}

/** "Just you", or "3 people". */
export const headLabel = (others: number) => (others ? `${others + 1} people` : "Just you");

/* ---------- Add or change someone ---------- */

const HAIR_LABEL: Record<Hair, string> = { none: "None", short: "Short", curly: "Curly", bob: "Bob", long: "Long", bun: "Bun", cap: "Cap", scarf: "Scarf" };
const EXTRA_LABEL: Record<Extra, string> = { glasses: "Glasses", beard: "Beard", earrings: "Earrings", freckles: "Freckles" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function PersonSheet({ person, onClose, onSaved }: { person?: Person; onClose: () => void; onSaved?: (p: Person) => void }) {
  const { others, save, remove } = usePeople();
  const [draft, setDraft] = useState<PersonInput>(() => person ?? {
    name: "", ageGroup: "adult", ...defaultPreferences("adult"), picture: letterPicture(nextHue(others.map((p) => p.picture.hue))),
  });
  const [view, setView] = useState<"details" | "picture" | "remove">("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const set = (d: Partial<PersonInput>) => setDraft((was) => ({ ...was, ...d }));
  const pictured = { ...draft, name: draft.name?.trim(), isMe: false };
  const name = draft.name?.trim();

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    const r = await save(draft, person?.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved?.(r.person);
    onClose();
  };
  const drop = async () => {
    setBusy(true);
    const ok = await remove(person!.id);
    setBusy(false);
    if (ok) return onClose();
    setView("details");
    setError("Couldn't remove them. Check your connection and try again.");
  };

  if (view === "picture") {
    return <PictureSheet person={pictured} onClose={() => setView("details")} onUse={(picture) => { set({ picture }); setView("details"); }} />;
  }
  if (view === "remove") {
    return (
      <Sheet title={`Remove ${name || "them"}?`} labelId="person-remove" onClose={() => setView("details")} closeLabel="Back"
        footer={<Button variant="primary" size="lg" block onClick={drop} disabled={busy} aria-busy={busy}>{busy ? "Removing…" : `Remove ${name || "them"}`}</Button>}>
        <p style={{ margin: 0 }}>They come off every trip they&apos;re on. Those trips are searched again without them.</p>
      </Sheet>
    );
  }
  return (
    <Sheet
      title={person ? `Edit ${personName(person)}` : "Add someone"} labelId="person-sheet" onClose={onClose} closeLabel="Cancel" height="88dvh"
      right={person && <button type="button" className="sdw-topbar__link" onClick={() => setView("remove")}>Remove</button>}
      footer={
        <>
          {error && <p className="lv-add__error" role="alert">{error}</p>}
          <Button variant="primary" size="lg" block onClick={submit} disabled={busy} aria-busy={busy}>
            {busy ? "Saving…" : person ? "Save" : `Add ${name || "them"}`}
          </Button>
          {!person && <p className="caption sdw-muted" style={{ margin: 0, textAlign: "center" }}>Saved for your next trips. No birthday needed.</p>}
        </>
      }
    >
      <div className="lv-person">
        <div className="lv-person__top">
          <button type="button" className="lv-person__pic" aria-label="Change picture" onClick={() => setView("picture")}>
            <Avatar person={pictured} size="lg" />
            <span className="lv-person__pencil"><Icon name="pencil" size="sm" /></span>
          </button>
          <div className="sdw-field" style={{ flex: 1 }}>
            <label className="sdw-field__label" htmlFor="person-name">What do you call them?</label>
            <input id="person-name" className="sdw-input" value={draft.name ?? ""} onChange={(e) => set({ name: e.target.value })} maxLength={40} autoComplete="off" placeholder="Optional" />
          </div>
        </div>

        <div className="lv-person__sec">
          <span className="sdw-field__label" id="person-age">Age</span>
          <div className="lv-ages" role="group" aria-labelledby="person-age">
            {AGE_GROUPS.map((g: AgeGroup) => (
              <button key={g} type="button" className="lv-age" aria-pressed={draft.ageGroup === g}
                onClick={() => g !== draft.ageGroup && set({ ageGroup: g, ...defaultPreferences(g) })}>
                <b>{AGE_GROUP[g].ages}</b><span>{AGE_GROUP[g].label}</span>
              </button>
            ))}
          </div>
          <span className="sdw-field__help" aria-live="polite">{AGE_GROUP[draft.ageGroup].fare}</span>
        </div>

        <div className="lv-person__sec">
          <span className="sdw-field__label">When they come along</span>
          <div>
            {preferencesFor(draft.ageGroup).map((p: Preference) => (
              <PrefRow key={p} id={`person-${p}`} label={PREFERENCE[p].label} note={PREFERENCE[p].note} checked={draft[p]} onChange={(on) => set({ [p]: on })} />
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

/** A label and a note on the left, a switch on the right; the whole row is the target. */
export function PrefRow({ id, label, note, checked, onChange, block }: {
  id: string; label: string; note: string; checked: boolean; onChange: (on: boolean) => void; block?: boolean;
}) {
  return (
    <label className={`lv-pref${block ? " lv-pref--block" : ""}`} htmlFor={id}>
      <span><b>{label}</b><small id={`${id}-note`}>{note}</small></span>
      <span className="sdw-switch">
        <input id={id} type="checkbox" role="switch" aria-label={label} aria-describedby={`${id}-note`} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </span>
    </label>
  );
}

/* ---------- Make a doodle ---------- */

const anyOf = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

/** Picks a picture: a doodle face put together from parts, or an initial. Opens on the doodle, since that's the fun one. */
export function PictureSheet({ person, onClose, onUse, busy, error }: {
  person: Pictured; onClose: () => void; onUse: (p: Picture) => void; busy?: boolean; error?: string;
}) {
  const [pic, setPic] = useState<Picture>({ ...person.picture, style: "doodle" });
  const set = (p: Partial<Picture>) => setPic((was) => ({ ...was, ...p }));
  const shuffle = () => setPic({
    style: "doodle", hue: anyOf(HUES), hair: anyOf(HAIRS.filter((h) => h !== pic.hair)), extras: EXTRAS.filter(() => Math.random() < 0.3),
  });
  return (
    <Sheet
      title={person.isMe ? "Your picture" : person.name ? `${person.name}'s picture` : "Their picture"} labelId="picture-sheet"
      onClose={onClose} closeLabel="Back" height="94dvh"
      right={<button type="button" className="sdw-topbar__link" onClick={shuffle}>Shuffle</button>}
      footer={
        <>
          {error && <p className="lv-add__error" role="alert">{error}</p>}
          <Button variant="primary" size="lg" block onClick={() => onUse(pic)} disabled={busy} aria-busy={busy}>{busy ? "Saving…" : "Use this"}</Button>
        </>
      }
    >
      <div className="lv-maker">
        <div className="lv-maker__top">
          <Avatar person={{ ...person, picture: pic }} size="xl" />
          <Segmented label="Picture" value={pic.style} onChange={(style) => set({ style })}
            options={[{ value: "doodle", label: "Doodle" }, { value: "letter", label: "Letter" }]} />
        </div>
        <div className="lv-person__sec">
          <span className="sdw-field__label" id="picture-hue">Colour</span>
          <div className="lv-maker__hues" role="group" aria-labelledby="picture-hue">
            {HUES.map((h) => <button key={h} type="button" className="lv-maker__hue" aria-label={cap(h)} aria-pressed={pic.hue === h} style={hueStyle(h)} onClick={() => set({ hue: h })} />)}
          </div>
        </div>
        {pic.style === "doodle" && (
          <>
            <div className="lv-person__sec">
              <span className="sdw-field__label" id="picture-hair">Hair</span>
              <div className="lv-maker__hairs" role="group" aria-labelledby="picture-hair">
                {HAIRS.map((h) => (
                  <button key={h} type="button" className="lv-maker__hair" aria-pressed={pic.hair === h} onClick={() => set({ hair: h })}>
                    <Face hair={h} blank /><span>{HAIR_LABEL[h]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="lv-person__sec">
              <span className="sdw-field__label" id="picture-extras">Extras</span>
              <div className="lv-maker__extras" role="group" aria-labelledby="picture-extras">
                {EXTRAS.map((x) => (
                  <button key={x} type="button" className="lv-option" aria-pressed={pic.extras.includes(x)}
                    onClick={() => set({ extras: EXTRAS.filter((e) => (e === x ? !pic.extras.includes(e) : pic.extras.includes(e))) })}>
                    {EXTRA_LABEL[x]}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
