"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  dateNear,
  dayWord,
  fmtDate,
  holidaysFor,
  isWeekend,
  leaveYearName,
  nextSpecial,
  num,
  saturdayHolidays,
  specialRange,
  suggestedExtraDays,
  toDate,
  userHolidayStatus,
  weekday,
  type ExtraDayOff,
  type ISODate,
  type PublicHoliday,
  type SaturdayPolicy,
  type SpecialLeave,
  type SpecialRule,
} from "@/lib/domain";
import { useSettings } from "@/lib/settings-store";
import { useLeave } from "@/lib/use-leave";
import { SubPage } from "@/components/leave/settings";
import { Button, Icon, Sheet, Stepper, Switch, type IconName } from "@/components/ui";

/** How Settings sums up the Saturday choice. */
const SATURDAY_VALUE: Record<SaturdayPolicy, string> = { pay: "Paid", company: "Company picks", choose: "I pick" };

const SATURDAY_OPTIONS: { value: SaturdayPolicy; label: string; then: string }[] = [
  { value: "pay", label: "I get paid, or I'm not sure", then: "Your leave stays the same" },
  { value: "company", label: "My company picks a day off", then: "You add the date when you know it" },
  { value: "choose", label: "I pick a day off", then: "Your leave goes up by a day" },
];

/** A UUID: extra_days_off.id is a uuid column. randomUUID needs a secure context, so fall back to getRandomValues. */
const newId = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const longDate = (iso: ISODate) => toDate(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Why a date can't be a day off, or undefined. */
const alreadyOff = (date: ISODate, holidays: PublicHoliday[]) =>
  isWeekend(date) ? "That's a weekend, so it's already off." : holidays.some((h) => h.observed === date) ? "That's already a public holiday." : undefined;

/** Saturday public holidays: pay, a day off the company names, or one the person picks (D-006). */
function SaturdayPolicyField() {
  const { settings: s, update } = useSettings();
  const { today } = useLeave();
  const holidays = holidaysFor(s.userHolidays);
  const ahead = saturdayHolidays(holidays).filter((h) => h.date >= today);
  const wrong = s.saturdayPolicy === "company" ? ahead.map((h) => s.inLieu[h.date] && alreadyOff(s.inLieu[h.date], holidays)).find(Boolean) : undefined;
  return (
    <>
      <div role="radiogroup" aria-label="When a public holiday falls on a Saturday">
        {SATURDAY_OPTIONS.map((o) => (
          <button key={o.value} type="button" role="radio" className="lv-radio" aria-checked={s.saturdayPolicy === o.value} onClick={() => update({ saturdayPolicy: o.value })}>
            <span><b>{o.label}</b><small>{o.then}</small></span><i aria-hidden="true" />
          </button>
        ))}
      </div>
      {ahead.length > 0 && (
        <div>
          <ul className="lv-sats" aria-label="Saturday holidays coming up">
            {ahead.map((h) => (
              <li key={h.date}>
                <span className="lv-ellipsis">{h.name} <span className="sdw-muted">· {longDate(h.date)}</span></span>
                {s.saturdayPolicy === "company"
                  ? <DateWord label={`Day off for ${h.name}`} value={s.inLieu[h.date] ?? ""} onChange={(v) => update({ inLieu: { ...s.inLieu, [h.date]: v } })} />
                  : <strong>{s.saturdayPolicy === "pay" ? "Paid" : "+1 day"}</strong>}
              </li>
            ))}
          </ul>
          <p className="lv-fieldnote" data-bad style={{ marginTop: 6 }} role="status">{wrong && `${wrong} Check the date.`}</p>
        </div>
      )}
    </>
  );
}

/** A date that reads as a word in a row. The real date field lies over it. */
function DateWord({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <span className="lv-dateword">
      {value ? fmtDate(value) : "Add date"}
      <input type="date" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* Not allowed here: the field still takes typing. */ } }} />
    </span>
  );
}

/** The choice as a row that opens the sheet. */
export function SaturdayRow() {
  const { settings: s } = useSettings();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="lv-setrow" onClick={() => setOpen(true)}>
        <span>Saturday holidays</span>
        <span className="lv-setrow__value">{SATURDAY_VALUE[s.saturdayPolicy]}<Icon name="chevron-right" size="sm" className="lv-setrow__chev" /></span>
      </button>
      {open && <SaturdaySheet onClose={() => setOpen(false)} />}
    </>
  );
}

function SaturdaySheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet big height="94dvh" title="If a holiday falls on a Saturday" labelId="lv-sat" onClose={onClose} footer={<Button variant="primary" size="lg" block onClick={onClose}>Done</Button>}>
      <SaturdayPolicyField />
    </Sheet>
  );
}

/* ---------- Extra days off ---------- */

type Kind = "special" | "floating" | "fixed" | "holiday";
const EDIT = "/settings/days-off/edit";
const isKind = (k: string | null): k is Kind => k === "special" || k === "floating" || k === "fixed" || k === "holiday";

const KINDS: { kind: Kind; icon: IconName; label: string; about: string }[] = [
  { kind: "special", icon: "gift", label: "Birthday or special leave", about: "Use it near a date" },
  { kind: "floating", icon: "calendar-days", label: "Day in lieu", about: "Use it any time this year" },
  { kind: "fixed", icon: "building-2", label: "Company day off", about: "Full or half day, on a set date" },
  { kind: "holiday", icon: "flag", label: "New public holiday", about: "Announced, but not in our calendar yet" },
];

const KindIcon = ({ icon, special }: { icon: IconName; special?: boolean }) => (
  <span className="lv-act__ico" data-hue={special ? "mustard" : undefined}><Icon name={icon} /></span>
);

/** The kinds of day off there are to add. */
export function KindSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet big title="What kind of day off?" labelId="lv-kind" onClose={onClose} footer={<Button variant="ghost" block onClick={onClose}>Cancel</Button>}>
      <div className="lv-acts">
        {KINDS.map((k) => (
          <Link key={k.kind} className="lv-act" style={{ minHeight: 64 }} href={`${EDIT}?kind=${k.kind}`}>
            <KindIcon icon={k.icon} special={k.kind === "special"} />
            <span><b>{k.label}</b><small>{k.about}</small></span>
            <Icon name="chevron-right" size="sm" />
          </Link>
        ))}
      </div>
    </Sheet>
  );
}

/** "Sun 28 Feb – Sun 28 Mar", or the one date. */
const spanOf = (from: ISODate, to: ISODate) => (from === to ? fmtDate(from, true) : `${fmtDate(from)} – ${fmtDate(to)}`);
const noWeekday = (text: string) => text.replace(/\b[A-Z][a-z]{2} (?=\d)/g, "");

/** Every day off the person has added, grouped by whether its date is theirs to choose. */
export function DaysOffList() {
  const { settings: s, update } = useSettings();
  const { rules, today } = useLeave();
  const holidays = holidaysFor(s.userHolidays);
  const choose = s.extraDaysOff.filter((e) => e.kind !== "fixed");
  const set = s.extraDaysOff.filter((e) => e.kind === "fixed").sort((a, b) => a.date.localeCompare(b.date));
  const added = [...s.userHolidays].sort((a, b) => a.date.localeCompare(b.date));
  const [offer] = suggestedExtraDays(today, s.extraDaysOff, holidays);

  const when = (e: ExtraDayOff) => {
    if (e.kind === "floating") return `${num(e.days)} ${dayWord(e.days)} · any time in ${leaveYearName(e.year, rules.yearStartMonth)}`;
    if (e.kind === "fixed") return e.portion === 1 ? fmtDate(e.date, true) : `${fmtDate(e.date)} · half day`;
    const y = nextSpecial(e, today);
    return `${num(e.days)} ${dayWord(e.days)} · ${y.from === y.to ? longDate(y.from) : `${noWeekday(fmtDate(y.from))} – ${longDate(y.to)}`}`;
  };
  const item = (href: string, name: string, about: string, icon: IconName, special?: boolean) => (
    <Link key={href} className="lv-act" href={href}>
      <KindIcon icon={icon} special={special} />
      <span style={{ minWidth: 0 }}><b className="lv-ellipsis">{name}</b><small>{about}</small></span>
      <Icon name="chevron-right" size="sm" />
    </Link>
  );

  return (
    <>
      {choose.length > 0 && (
        <Items title="You choose when">
          {choose.map((e) => item(`${EDIT}?id=${e.id}`, e.name, when(e), e.kind === "special" ? "gift" : "calendar-days", e.kind === "special"))}
        </Items>
      )}
      {set.length > 0 && (
        <Items title="Set dates">
          {set.map((e) => item(`${EDIT}?id=${e.id}`, e.name, when(e), e.portion === 1 ? "building-2" : "clock"))}
        </Items>
      )}
      {added.length > 0 && (
        <Items title="Public holidays you added">
          {added.map((h) => item(`${EDIT}?holiday=${h.date}`, h.name, `${fmtDate(h.date, true)}${userHolidayStatus(h) === "confirmed" ? " · confirmed" : ""}`, "flag"))}
        </Items>
      )}
      {offer && (
        <Items title="Does your company give this half day?">
          <div className="lv-act" style={{ cursor: "default" }}>
            <KindIcon icon="clock" />
            <span><b>{offer.name}</b><small>{fmtDate(offer.date)} · half day</small></span>
            <Button variant="secondary" size="sm" aria-label={`Add ${offer.name}`}
              onClick={() => update({ extraDaysOff: [...s.extraDaysOff, { id: newId(), kind: "fixed", portion: 0.5, ...offer }] })}>Add</Button>
          </div>
        </Items>
      )}
    </>
  );
}

function Items({ title, children }: { title: string; children: ReactNode }) {
  return <section className="lv-grp" aria-label={title}><h2>{title}</h2><div className="lv-box">{children}</div></section>;
}

/* ---------- Adding and editing one ---------- */

/** Picks the form for a link, or says the day off is no longer there. */
export function DayOffForm({ kind, id, holiday }: { kind: string | null; id: string | null; holiday: string | null }) {
  const { settings: s } = useSettings();
  // As it was when the form opened: saving or removing changes the list just before the form closes.
  const [day] = useState(() => (id ? s.extraDaysOff.find((e) => e.id === id) : undefined));
  const [added] = useState(() => (holiday ? s.userHolidays.find((h) => h.date === holiday) : undefined));
  const which = day?.kind ?? (added ? "holiday" : isKind(kind) ? kind : undefined);
  if (which === "special") return <SpecialForm was={day?.kind === "special" ? day : undefined} />;
  if (which === "floating") return <FloatingForm was={day?.kind === "floating" ? day : undefined} />;
  if (which) return <DateForm holiday={which === "holiday"} was={day?.kind === "fixed" ? day : undefined} wasHoliday={added} />;
  return <SubPage title="Not found" back={BACK}><p className="sdw-muted" style={{ margin: 0 }}>That day off isn&apos;t in your list any more.</p></SubPage>;
}

const BACK = { href: "/settings/days-off", label: "Extra days off" };

/** Adds, changes or removes an extra day off, then goes back to the list. */
function useDayOff(was?: ExtraDayOff) {
  const { settings: s, update } = useSettings();
  const router = useRouter();
  const done = () => router.push(BACK.href);
  return {
    save: (next: ExtraDayOff) => {
      update({ extraDaysOff: was ? s.extraDaysOff.map((e) => (e.id === was.id ? next : e)) : [...s.extraDaysOff, next] });
      done();
    },
    remove: was && (() => { update({ extraDaysOff: s.extraDaysOff.filter((e) => e.id !== was.id) }); done(); }),
  };
}

function FormPage({ title, ready, onSave, onRemove, children }: { title: string; ready: boolean; onSave: () => void; onRemove?: () => void; children: ReactNode }) {
  return (
    <form style={{ display: "contents" }} onSubmit={(e) => { e.preventDefault(); if (ready) onSave(); }}>
      <SubPage title={title} back={BACK}
        right={onRemove && <button type="button" className="sdw-topbar__link lv-textbtn" onClick={onRemove}>Remove</button>}
        footer={<Button variant="primary" size="lg" block type="submit" disabled={!ready}>Save</Button>}>
        {children}
      </SubPage>
    </form>
  );
}

function NameField({ value, onChange, example }: { value: string; onChange: (v: string) => void; example: string }) {
  return (
    <label className="sdw-field">
      <span className="sdw-field__label">Name</span>
      <input className="sdw-input" type="text" value={value} maxLength={40} placeholder={example} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function DateField({ label, value, onChange, bad, max }: { label: string; value: string; onChange: (v: string) => void; bad?: boolean; max?: string }) {
  return (
    <label className="sdw-field" style={{ minWidth: 0 }}>
      <span className="sdw-field__label">{label}</span>
      <input className="sdw-input" type="date" value={value} min="1900-01-01" max={max} aria-invalid={bad || undefined} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A date field gives half-typed years like 0002 too. */
const isDate = (iso: string) => iso >= "1900-01-01";

const RULES: { value: SpecialRule; label: string }[] = [
  { value: "day", label: "On the day" },
  { value: "month", label: "Same month" },
  { value: "week", label: "1 week either side" },
  { value: "fortnight", label: "2 weeks either side" },
  { value: "monthEither", label: "1 month either side" },
  { value: "dates", label: "Choose dates" },
];

function SpecialForm({ was }: { was?: SpecialLeave }) {
  const { today } = useLeave();
  const { save, remove } = useDayOff(was);
  // Chosen dates belong to one year, so show the date in that year too.
  const [d, setD] = useState<SpecialLeave>(() => {
    if (!was) return { id: newId(), kind: "special", name: "Birthday leave", date: "", days: 1, rule: "fortnight", yearly: true };
    if (was.rule !== "dates") return was;
    const { date, from, to } = nextSpecial(was, today);
    return { ...was, date, from, to };
  });
  const set = (patch: Partial<SpecialLeave>) => setD((x) => ({ ...x, ...patch }));
  const own = d.rule === "dates";
  const y = isDate(d.date) ? (own ? { ...specialRange(d.date, "dates", d), date: d.date } : nextSpecial(d, today)) : undefined;
  const ownOk = !own || (isDate(d.from ?? "") && isDate(d.to ?? "") && d.from! <= d.to!);
  const over = !own && !d.yearly && !!y && y.to < today;

  const pick = (rule: SpecialRule) => {
    if (rule === "dates" && !own) return set({ rule, from: y?.from ?? "", to: y?.to ?? "" });
    set({ rule, ...(rule !== "dates" && { from: undefined, to: undefined }) });
  };
  const onSave = () => save({ ...d, name: d.name.trim(), date: own ? dateNear(d.date, d.from!) : d.date });

  return (
    <FormPage title="Special leave" ready={!!d.name.trim() && !!y && ownOk} onSave={onSave} onRemove={remove}>
      <NameField value={d.name} example="Birthday leave" onChange={(name) => set({ name })} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 16 }}>
        <DateField label="Date" value={d.date} onChange={(date) => set({ date })} />
        <div className="sdw-field">
          <span className="sdw-field__label" aria-hidden="true">Days</span>
          <div style={{ height: 48, display: "flex", alignItems: "center" }}>
            <Stepper label="Days" less="One day less" more="One day more" width={44} value={d.days}
              onLess={() => set({ days: Math.max(1, d.days - 1) })} onMore={() => set({ days: Math.min(10, d.days + 1) })} />
          </div>
        </div>
      </div>
      <div className="sdw-field" role="group" aria-labelledby="lv-rule">
        <span className="sdw-field__label" id="lv-rule">When you can use it</span>
        <div className="lv-picks">
          {RULES.map((r) => <button key={r.value} type="button" className="lv-pick" aria-pressed={d.rule === r.value} onClick={() => pick(r.value)}>{r.label}</button>)}
        </div>
      </div>
      <div className="lv-when" aria-live="polite">
        {own ? (
          <div className="lv-when__own">
            <label>From<input className="sdw-input" type="date" value={d.from ?? ""} onChange={(e) => set({ from: e.target.value })} /></label>
            <label>Until<input className="sdw-input" type="date" value={d.to ?? ""} min={d.from} aria-invalid={!!d.from && !!d.to && !ownOk || undefined} onChange={(e) => set({ to: e.target.value })} /></label>
          </div>
        ) : (
          <>
            <b>Use it</b>
            <strong>{y ? spanOf(y.from, y.to) : "Add your date first"}</strong>
            <span>{over ? "These dates have passed." : "Trips use this before your annual leave."}</span>
          </>
        )}
      </div>
      <div className="lv-box">
        <div className="lv-setrow" style={{ minHeight: 56 }}>
          <label htmlFor="lv-yearly">Every year</label>
          {/* A one-off keeps the date shown, not the birth year it may have been typed with. */}
          <Switch id="lv-yearly" checked={d.yearly} onChange={(yearly) => set({ yearly, ...(!yearly && y && { date: y.date }) })} />
        </div>
      </div>
    </FormPage>
  );
}

type Floating = Extract<ExtraDayOff, { kind: "floating" }>;

function FloatingForm({ was }: { was?: Floating }) {
  const { picture, rules } = useLeave();
  const { save, remove } = useDayOff(was);
  const [d, setD] = useState<Floating>(() => was ?? { id: newId(), kind: "floating", name: "Day in lieu", year: picture.currentYear, days: 1 });
  const years = [...new Set([d.year, was?.year ?? d.year, picture.currentYear, picture.currentYear + 1])].sort((a, b) => a - b);
  return (
    <FormPage title="Day in lieu" ready={!!d.name.trim()} onSave={() => save({ ...d, name: d.name.trim() })} onRemove={remove}>
      <NameField value={d.name} example="Day in lieu" onChange={(name) => setD({ ...d, name })} />
      <div className="sdw-field" role="group" aria-labelledby="lv-yr">
        <span className="sdw-field__label" id="lv-yr">Use it in</span>
        <div className="lv-picks">
          {years.map((y) => <button key={y} type="button" className="lv-pick" aria-pressed={d.year === y} onClick={() => setD({ ...d, year: y })}>{leaveYearName(y, rules.yearStartMonth)}</button>)}
        </div>
      </div>
      <div className="lv-box">
        <div className="lv-setrow" style={{ minHeight: 60 }}>
          <span>Days<small>Adds to annual leave</small></span>
          <Stepper label="Days" less="Half a day less" more="Half a day more" width={44} value={num(d.days)}
            onLess={() => setD({ ...d, days: Math.max(0.5, d.days - 0.5) })} onMore={() => setD({ ...d, days: Math.min(10, d.days + 0.5) })} />
        </div>
      </div>
    </FormPage>
  );
}

type Fixed = Extract<ExtraDayOff, { kind: "fixed" }>;

/** A day off on a set date: one the company gives, or a public holiday MOM's calendar doesn't have yet. */
function DateForm({ holiday, was, wasHoliday }: { holiday: boolean; was?: Fixed; wasHoliday?: { date: string; name: string } }) {
  const { settings: s, update } = useSettings();
  const router = useRouter();
  const day = useDayOff(was);
  const [name, setName] = useState((was ?? wasHoliday)?.name ?? "");
  const [date, setDate] = useState((was ?? wasHoliday)?.date ?? "");
  const [portion, setPortion] = useState<1 | 0.5>(was?.portion ?? 1);

  const others = s.userHolidays.filter((h) => h.date !== wasHoliday?.date);
  const problem = !isDate(date) ? undefined
    : holiday && weekday(date) === 0 ? "For a Sunday holiday, add the Monday."
    : holiday && isWeekend(date) ? undefined
    : alreadyOff(date, holidaysFor(others))
      ?? (!holiday && s.extraDaysOff.some((e) => e.kind === "fixed" && e.id !== was?.id && e.date === date) ? "You've already added that date." : undefined);

  const setHolidays = (userHolidays: typeof others) => { update({ userHolidays }); router.push(BACK.href); };
  const onSave = () => (holiday
    ? setHolidays([...others, { name: name.trim(), date }].sort((a, b) => a.date.localeCompare(b.date)))
    : day.save({ id: was?.id ?? newId(), kind: "fixed", name: name.trim(), date, portion }));
  // An unchanged holiday that MOM has since confirmed can still be saved or removed.
  const same = date === wasHoliday?.date;
  return (
    <FormPage title={holiday ? "New public holiday" : "Company day off"} ready={!!name.trim() && isDate(date) && (!problem || same)} onSave={onSave}
      onRemove={holiday ? wasHoliday && (() => setHolidays(others)) : day.remove}>
      <NameField value={name} example={holiday ? "Polling Day" : "Company holiday"} onChange={setName} />
      <div>
        <DateField label="Date" value={date} bad={!!problem && !same} onChange={setDate} />
        <p className="lv-fieldnote" data-bad={(!!problem && !same) || undefined} style={{ marginTop: 6 }} role="status">{!same && problem || (isDate(date) ? fmtDate(date, true) : "")}</p>
      </div>
      {!holiday && (
        <div className="lv-picks" role="group" aria-label="How much of the day">
          {([1, 0.5] as const).map((p) => <button key={p} type="button" className="lv-pick" aria-pressed={portion === p} onClick={() => setPortion(p)}>{p === 1 ? "Full day" : "Half day"}</button>)}
        </div>
      )}
    </FormPage>
  );
}
