"use client";

import { useState } from "react";
import {
  fmtDate,
  holidaysFor,
  isWeekend,
  num,
  saturdayHolidays,
  suggestedExtraDays,
  userHolidayStatus,
  type ExtraDayOff,
  type SaturdayPolicy,
} from "@/lib/domain";
import { useSettings } from "@/lib/settings-store";
import { useLeave } from "@/lib/use-leave";
import { Button, Chip, ChipButton, Icon, IconButton, Segmented, Stepper } from "@/components/ui";

const SATURDAY_OPTIONS: { value: SaturdayPolicy; label: string }[] = [
  { value: "pay", label: "Extra pay, or not sure" },
  { value: "company", label: "A day off my company names" },
  { value: "choose", label: "A day off I choose" },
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

/** Saturday public holidays: pay, a day off the company names, or one the person picks (D-006). */
export function SaturdayPolicyField({ id = "sat" }: { id?: string }) {
  const { settings: s, update } = useSettings();
  const { today } = useLeave();
  const holidays = holidaysFor(s.userHolidays);
  const ahead = saturdayHolidays(holidays).filter((h) => h.date >= today);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "12px 0" }}>
      <label className="sdw-field" htmlFor={id}>
        <span className="sdw-field__label">When a public holiday falls on a Saturday, I get</span>
        <span className="sdw-select-wrap">
          <select id={id} className="sdw-select" value={s.saturdayPolicy} onChange={(e) => update({ saturdayPolicy: e.target.value as SaturdayPolicy })}>
            {SATURDAY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <Icon name="chevron-down" />
        </span>
      </label>
      {s.saturdayPolicy === "pay" && (
        <p className="caption sdw-muted" style={{ margin: 0 }}>Your employer gives a day off or a day&apos;s pay; it chooses which. Pay doesn&apos;t change your leave.</p>
      )}
      {s.saturdayPolicy === "choose" && (
        <p className="caption sdw-muted" style={{ margin: 0 }}>
          {ahead.length
            ? `Adds a day to your balance for each: ${ahead.map((h) => `${h.name} (${fmtDate(h.date, true)})`).join(", ")}.`
            : "No Saturday holidays ahead in the published years."}
        </p>
      )}
      {s.saturdayPolicy === "company" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {ahead.length === 0 && <p className="caption sdw-muted" style={{ margin: 0 }}>No Saturday holidays ahead in the published years.</p>}
          {ahead.map((h) => {
            const v = s.inLieu[h.date] ?? "";
            const clash = v !== "" && (isWeekend(v) ? "weekend" : holidays.some((x) => x.observed === v) ? "holiday" : undefined);
            const bad = Boolean(clash);
            return (
              <label key={h.date} className="lv-setrow" style={{ flexWrap: "wrap" }}>
                <span>{h.name}<span className="caption sdw-muted" style={{ display: "block" }}>{fmtDate(h.date, true)} · day off on</span></span>
                <input type="date" className="sdw-input" style={{ width: 170 }} value={v} aria-invalid={bad || undefined}
                  onChange={(e) => update({ inLieu: { ...s.inLieu, [h.date]: e.target.value } })} />
                {bad && (
                  <span className="caption" style={{ flexBasis: "100%", color: "var(--error-fg)" }}>
                    {clash === "weekend" ? "That's a weekend, so it's already off." : "That's already a public holiday."} Check the date your company gave.
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Settings · Extra days off: employer half days and company holidays (fixed), birthday leave and the like (floating). */
export function ExtraDaysOff() {
  const { settings: s, update } = useSettings();
  const { today, picture } = useLeave();
  const { currentYear } = picture;
  const [kind, setKind] = useState<ExtraDayOff["kind"]>("fixed");
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [portion, setPortion] = useState<"1" | "0.5">("0.5");
  const [year, setYear] = useState(currentYear);
  const [days, setDays] = useState(1);

  const add = (e: ExtraDayOff) => update({ extraDaysOff: [...s.extraDaysOff, e].sort(byWhen) });
  const remove = (id: string) => update({ extraDaysOff: s.extraDaysOff.filter((e) => e.id !== id) });
  const suggestions = suggestedExtraDays(today, s.extraDaysOff, holidaysFor(s.userHolidays)).slice(0, 3);
  const weekendDate = kind === "fixed" && date !== "" && isWeekend(date);
  const canAdd = name.trim() !== "" && (kind === "floating" || (date !== "" && !weekendDate));

  const submit = () => {
    if (!canAdd) return;
    add(kind === "fixed"
      ? { id: newId(), name: name.trim(), kind, date, portion: portion === "1" ? 1 : 0.5 }
      : { id: newId(), name: name.trim(), kind, year, days });
    setName("");
    setDate("");
  };

  return (
    <section className="sdw-card" style={{ padding: "4px 18px 16px" }} aria-labelledby="lv-extra">
      <h2 className="overline sdw-muted" id="lv-extra" style={{ margin: "14px 0 2px" }}>Extra days off</h2>
      <p className="caption sdw-muted" style={{ margin: "0 0 8px" }}>
        From your employer, on top of public holidays. A fixed date makes that day free in every trip; a floating day adds to your balance.
      </p>

      {s.extraDaysOff.length > 0 && (
        <ul className="lv-list" aria-label="Your extra days off">
          {s.extraDaysOff.map((e) => (
            <li key={e.id} className="lv-setrow">
              <span>
                {e.name}
                <span className="caption sdw-muted" style={{ display: "block" }}>
                  {e.kind === "fixed"
                    ? `${fmtDate(e.date, true)} · ${e.portion === 1 ? "full day" : "half day"}${e.date < today ? " · past" : ""}`
                    : `Floating · ${e.year} · ${num(e.days)} ${e.days === 1 ? "day" : "days"}`}
                </span>
              </span>
              <IconButton icon="x" label={`Remove ${e.name}`} small onClick={() => remove(e.id)} />
            </li>
          ))}
        </ul>
      )}

      {suggestions.length > 0 && (
        <div className="sdw-row" style={{ flexWrap: "wrap", gap: 8, padding: "10px 0 4px" }} aria-label="Common half days">
          {suggestions.map((x) => (
            <ChipButton key={x.date} icon="plus" onClick={() => add({ id: newId(), name: x.name, kind: "fixed", date: x.date, portion: 0.5 })}>
              {x.name} · {fmtDate(x.date)} · half
            </ChipButton>
          ))}
        </div>
      )}

      <div className="lv-addform">
        <Segmented label="Kind of day off" value={kind} onChange={setKind}
          options={[{ value: "fixed", label: "Fixed date" }, { value: "floating", label: "Floating" }]} />
        <label className="sdw-field">
          <span className="sdw-field__label">Name</span>
          <input className="sdw-input" value={name} placeholder={kind === "fixed" ? "e.g. Company holiday" : "e.g. Birthday leave"} onChange={(e) => setName(e.target.value)} />
        </label>
        {kind === "fixed" ? (
          <div className="lv-addform__row">
            <label className="sdw-field" style={{ flex: 1 }}>
              <span className="sdw-field__label">Date</span>
              <input type="date" className="sdw-input" value={date} aria-invalid={weekendDate || undefined} onChange={(e) => setDate(e.target.value)} />
            </label>
            <Segmented label="Full or half day" value={portion} onChange={setPortion}
              options={[{ value: "1", label: "Full" }, { value: "0.5", label: "Half" }]} />
          </div>
        ) : (
          <div className="lv-addform__row">
            <label className="sdw-field" style={{ flex: 1 }}>
              <span className="sdw-field__label">Leave year</span>
              <span className="sdw-select-wrap">
                <select className="sdw-select" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {[currentYear, currentYear + 1].map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
                <Icon name="chevron-down" />
              </span>
            </label>
            <Stepper label="Days" less="Half a day less" more="Half a day more" width={40} value={num(days)}
              onLess={() => setDays(Math.max(0.5, days - 0.5))} onMore={() => setDays(Math.min(10, days + 0.5))} />
          </div>
        )}
        {weekendDate && <p className="caption sdw-muted" style={{ margin: 0 }}>That&apos;s a weekend, so it&apos;s already off.</p>}
        <Button variant="secondary" icon="plus" disabled={!canAdd} onClick={submit} style={{ alignSelf: "flex-start" }}>Add day off</Button>
      </div>
    </section>
  );
}

const whenOf = (e: ExtraDayOff) => (e.kind === "fixed" ? e.date : `${e.year}-99`);
const byWhen = (a: ExtraDayOff, b: ExtraDayOff) => whenOf(a).localeCompare(whenOf(b));

/** Settings · Public holidays you added: one-offs like Polling Day, until MOM's dataset has them. */
export function UserHolidays() {
  const { settings: s, update } = useSettings();
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const canAdd = date !== "" && name.trim() !== "" && !s.userHolidays.some((h) => h.date === date);

  const submit = () => {
    if (!canAdd) return;
    update({ userHolidays: [...s.userHolidays, { date, name: name.trim() }].sort((a, b) => a.date.localeCompare(b.date)) });
    setDate("");
    setName("");
  };

  return (
    <section className="sdw-card" style={{ padding: "4px 18px 16px" }} aria-labelledby="lv-userhol">
      <h2 className="overline sdw-muted" id="lv-userhol" style={{ margin: "14px 0 2px" }}>Public holidays you added</h2>
      <p className="caption sdw-muted" style={{ margin: "0 0 8px" }}>
        For a holiday announced before MOM&apos;s data has it, such as Polling Day. Once MOM&apos;s data has the date, theirs is used.
      </p>
      {s.userHolidays.length > 0 && (
        <ul className="lv-list" aria-label="Holidays you added">
          {s.userHolidays.map((h) => (
            <li key={h.date} className="lv-setrow">
              <span>
                {h.name}
                <span className="caption sdw-muted" style={{ display: "block" }}>{fmtDate(h.date, true)}</span>
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {userHolidayStatus(h) === "confirmed" ? <Chip kind="info" icon="badge-check">Confirmed by MOM</Chip> : <Chip kind="outline">Added by you</Chip>}
                <IconButton icon="x" label={`Remove ${h.name}`} small onClick={() => update({ userHolidays: s.userHolidays.filter((x) => x.date !== h.date) })} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="lv-addform">
        <div className="lv-addform__row">
          <label className="sdw-field" style={{ flex: 1 }}>
            <span className="sdw-field__label">Date</span>
            <input type="date" className="sdw-input" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="sdw-field" style={{ flex: 2 }}>
            <span className="sdw-field__label">Name</span>
            <input className="sdw-input" value={name} placeholder="e.g. Polling Day" onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <Button variant="secondary" icon="plus" disabled={!canAdd} onClick={submit} style={{ alignSelf: "flex-start" }}>Add holiday</Button>
      </div>
    </section>
  );
}
