"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  addDays, airlineName, eachDay, fmtDate, holidaysFor, isWeekend, leaveFor, monthShort, num, sgd, toDate, toISO, weekday, windowKey, windowsFor, type ISODate,
} from "@/lib/domain";
import { SALE_HORIZON_DAYS } from "@/lib/fares/serpapi";
import { useNow } from "@/lib/use-now";
import type { Trip } from "@/lib/data/types";
import { holidayDays } from "@/lib/data/holiday-days";
import { useTripStore } from "@/lib/trips-store";
import { HolidayArt, LionDance } from "@/components/leave/holiday-art";
import { TripGate } from "@/components/leave/trip-gate";
import { peopleOn } from "@/components/leave/trips";
import { useRanking, useTripSettings } from "@/lib/use-trips";
import { Segmented, TopBar, useToast } from "@/components/ui";

const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The holiday the lion dances for. */
const LION = "Chinese New Year";

/** Screen 8 · Calendar heat-strip: each day shows the cheapest window departing then (P1 "all windows"). */
export function CalendarScreen({ id }: { id: string }) {
  return <TripGate id={id}>{(trip) => <Calendar trip={trip} />}</TripGate>;
}

function Calendar({ trip }: { trip: Trip }) {
  const settings = useTripSettings();
  const { top } = useRanking(trip);
  const { checkDates } = useTripStore();
  const toast = useToast();
  /** Counts taps on a Chinese New Year day: each one sends the lion round again. */
  const [dance, setDance] = useState(0);

  // Cheapest known price per departure day: screened calendar prices, overridden by priced itineraries.
  const cheapest = useMemo(() => {
    const m = new Map<ISODate, number>(Object.entries(trip.screen ?? {}));
    for (const w of trip.priced) m.set(w.depart, Math.min(m.get(w.depart) ?? Infinity, w.price));
    return m;
  }, [trip]);
  // Quintiles across the whole trip range → heat-1 … heat-5 (single-hue, colour-blind safe).
  const level = useMemo(() => {
    const sorted = [...cheapest.values()].sort((a, b) => a - b);
    return (p: number) => Math.min(5, Math.max(1, Math.ceil(((sorted.indexOf(p) + 1) / sorted.length) * 5)));
  }, [cheapest]);

  const months = useMemo(() => {
    const out: { y: number; m: number }[] = [];
    for (const d of eachDay(trip.earliest, trip.latest)) {
      if (cheapest.size && !cheapest.has(d)) continue; // a month with no prices (not on sale yet) has nothing to show
      const dt = toDate(d);
      const k = { y: dt.getUTCFullYear(), m: dt.getUTCMonth() };
      if (!out.some((o) => o.y === k.y && o.m === k.m)) out.push(k);
    }
    return out;
  }, [trip, cheapest]);

  const firstPick = top[0]?.depart ?? trip.earliest;
  const [sel, setSel] = useState<ISODate>(firstPick);
  const selDt = toDate(sel);
  const [month, setMonth] = useState(`${selDt.getUTCFullYear()}-${selDt.getUTCMonth()}`);
  const [y, m] = month.split("-").map(Number);
  const first = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const lead = (weekday(first) + 6) % 7; // Monday-first grid
  const rankOn = new Map(top.map((w) => [w.depart, w.rank]));
  // Only the windows searched: days not on sale yet have none, nor, with someone at school along, days outside the holidays.
  const holidays = useMemo(() => holidayDays(holidaysFor(settings.userHolidays)), [settings.userHolidays]);
  const inMonth = Array.from({ length: daysInMonth }, (_, i) => addDays(first, i)).filter((d) => holidays.has(d));
  const searched = useMemo(() => new Set(windowsFor(trip).filter((w) => cheapest.has(w.depart)).map(windowKey)), [trip, cheapest]);
  const priceLabel = peopleOn(trip) > 1 ? `Price for ${peopleOn(trip)}` : "Price";

  const [asked, setAsked] = useState<Record<string, "checking" | "none">>({});
  const check = async (ret: ISODate) => {
    const key = windowKey({ depart: sel, ret });
    setAsked((a) => ({ ...a, [key]: "checking" }));
    const r = await checkDates(trip.id, sel, ret);
    setAsked(({ [key]: _, ...rest }) => ("found" in r && !r.found ? { ...rest, [key]: "none" } : rest));
    if ("error" in r) toast.show(r.error);
  };

  // Windows departing the selected day, one per trip length: the ranked ones, then the rest that were checked, then estimates.
  const rows = trip.lengths.map((len) => {
    const ret = addDays(sel, len - 1);
    const priced = trip.priced.find((w) => w.depart === sel && w.ret === ret);
    const ranked = top.find((w) => w.depart === sel && w.ret === ret);
    const screen = trip.screen?.[sel];
    // Screening assumes an evening departure is available (ranking-algorithm.md §2), so leave is optimistic.
    const leave = leaveFor({ depart: sel, ret, departTime: priced?.departTime ?? "19:00" }, settings).leaveDays;
    const price = priced ? sgd(priced.price, priced.confidence === "indicative") : screen ? sgd(screen, true) : "—";
    const tag = ranked ? `No.${ranked.rank} · ${airlineName(ranked.carrier)}` : priced ? airlineName(priced.carrier) : undefined;
    return { len, ret, leave, price, tag, rank: ranked?.rank };
  }).filter((r) => searched.has(windowKey({ depart: sel, ret: r.ret })))
    .sort((a, b) => (a.rank ?? (a.tag ? 4 : 5)) - (b.rank ?? (b.tag ? 4 : 5)) || a.len - b.len);
  const checked = rows.filter((r) => r.tag), rough = rows.filter((r) => !r.tag);
  const today = holidays.get(sel);
  const cells = (r: (typeof rows)[number], note: ReactNode) => (
    <>
      <span style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ font: "500 14px/18px var(--font-sans)" }}>{fmtDate(sel).replace(/ \w+$/, "")} – {fmtDate(r.ret)}</span>
        {note}
      </span>
      {[[priceLabel, r.price], ["Away", `${r.len} d`], ["Leave", `${num(r.leave)} d`]].map(([label, value]) => (
        <span key={label} style={{ textAlign: "right" }}><span className="caption sdw-muted" style={{ display: "block" }}>{label}</span><strong>{value}</strong></span>
      ))}
    </>
  );

  const lastOnSale = addDays(toISO(useNow()), SALE_HORIZON_DAYS);
  const waiting = trip.latest > lastOnSale && ![...cheapest.keys()].some((d) => d > lastOnSale);
  const hint = waiting ? `Dates after ${fmtDate(lastOnSale).slice(4)} aren't on sale yet.` : "Tap a day to see the dates you could go.";

  return (
    // Phones: one screen. The month grid stays put; the selected day's dates scroll inside the sheet if they must.
    <div className="lv-page lv-page--tight lv-fit-m lv-calpage">
      <TopBar back={{ href: `/trips/${trip.id}`, label: trip.name }} right={<span className="caption sdw-muted">{searched.size} date options</span>} />
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h1 className="display-l" style={{ margin: 0 }}>{MONTH_LONG[m]}</h1>
        {months.length > 1 && (
          <Segmented label="Month" value={month} onChange={setMonth}
            options={months.map((o) => ({ value: `${o.y}-${o.m}`, label: monthShort(o.m) }))} />
        )}
      </div>
      <p className="caption sdw-muted lv-calpage__hint" style={{ margin: 0 }}>{hint}</p>

      <div className="lv-cal" aria-hidden="true">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="lv-cal__dow">{d}</span>)}
      </div>
      <div className="lv-cal lv-cal--days" role="group" aria-label={`Departure days, ${MONTH_LONG[m]} ${y}`} style={{ gridTemplateRows: `repeat(${Math.ceil((lead + daysInMonth) / 7)}, auto)` }}>
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const d = addDays(first, i);
          const p = cheapest.get(d);
          const lv = p != null ? level(p) : 0;
          const r = rankOn.get(d);
          const we = isWeekend(d);
          const hol = holidays.get(d);
          const out = d < trip.earliest || d > trip.latest;
          return (
            <button
              key={d} type="button" className={`lv-day ${we ? "lv-day--we" : ""} ${hol ? "lv-day--hol" : ""}`} aria-pressed={d === sel} disabled={out || p == null}
              onClick={() => { setSel(d); if (hol?.name === LION) setDance((n) => n + 1); }}
              aria-label={`${fmtDate(d)}${lv ? `, cost level ${lv} of 5` : ", no price yet"}${r ? `, No.${r} of your top 3 leaves` : ""}${we ? ", weekend" : ""}${hol ? `, ${hol.label}` : ""}`}
            >
              {hol ? (
                <span className="lv-day__hol">{i + 1}<HolidayArt key={dance} name={hol.art} size={24} className={hol.name === LION && dance > 0 ? "lv-hop" : undefined} /></span>
              ) : <span>{i + 1}</span>}
              <span className="lv-day__bar" style={{ background: lv ? `var(--heat-${lv})` : "transparent" }} />
              {r && <span className={`lv-day__rank ${r === 1 ? "lv-day__rank--1" : ""}`}>{r}</span>}
            </button>
          );
        })}
        <LionRun key={`${month}/${dance}`} days={inMonth.filter((d) => holidays.get(d)!.name === LION).map((d) => lead + Number(d.slice(8)) - 1)} />
      </div>

      <div className="sdw-legend" style={{ justifyContent: "space-between" }}>
        <span>Cheap <span className="sdw-heat__scale" aria-hidden="true"><i className="h1" /><i className="h2" /><i className="h3" /><i className="h4" /><i className="h5" /></span> Dear</span>
        {inMonth.length > 0
          ? <span><HolidayArt name={holidays.get(inMonth[0])!.art} size={16} /><span className="lv-wide">Public holiday</span><span className="lv-narrow">Holiday</span></span>
          : <span><span style={{ width: 12, height: 12, borderRadius: 3, background: "var(--surface-sunken)" }} />Weekend</span>}
        <span>① Top 3</span>
      </div>

      <section className="lv-daysheet" aria-live="polite" aria-label="Dates leaving on the selected day">
        <span className="sdw-sheet__grab lv-only-mobile" aria-hidden="true" style={{ position: "static", display: "block", margin: "0 auto 10px" }} />
        <div className="lv-daysheet__head">
          <h2 className="title" style={{ margin: 0 }}>Departing {fmtDate(sel)}</h2>
          {today && <span className="caption sdw-muted"><HolidayArt name={today.art} size={18} />{today.label}</span>}
        </div>
        <div className="lv-daysheet__list">
          {checked.map((r) => {
            const body = cells(r, <span className="caption sdw-muted">{r.tag}</span>);
            return r.rank ? <Link key={r.len} href={`/trips/${trip.id}?w=${r.rank}`} className="lv-winrow">{body}</Link> : <div key={r.len} className="lv-winrow">{body}</div>;
          })}
          {rough.length > 0 && <p className="caption sdw-muted" style={{ margin: checked.length ? "4px 0 0" : 0 }}>Rough prices, not checked on your airlines yet</p>}
          {rough.map((r) => {
            const state = asked[windowKey({ depart: sel, ret: r.ret })];
            return state === "none"
              ? <div key={r.len} className="lv-winrow lv-winrow--rough">{cells(r, <span className="caption" style={{ color: "var(--high-fg)" }}>None of your airlines</span>)}</div>
              : (
                <button key={r.len} type="button" className="lv-winrow lv-winrow--rough" onClick={() => check(r.ret)} disabled={state === "checking"} aria-busy={state === "checking"}>
                  {cells(r, <span className="lv-winrow__check">{state === "checking" ? "Checking…" : "Check price"}</span>)}
                </button>
              );
          })}
        </div>
      </section>
      {toast.node}
    </div>
  );
}

/** Seconds the lion takes to cross a day. */
const STRIDE = 0.8;

/**
 * The lion dances once across the Chinese New Year days (D-036), in row after row when they span two weeks: off the end of
 * Sunday, back in on Monday. `days` are places in the grid, from 0. Decoration only: it takes no taps, and app.css hides it
 * for anyone who asks for less motion.
 */
function LionRun({ days }: { days: number[] }) {
  const runs: { row: number; col: number; n: number; after: number }[] = [];
  days.forEach((at, i) => {
    const row = Math.floor(at / 7), last = runs.at(-1);
    if (last?.row === row) last.n++;
    else runs.push({ row, col: at % 7, n: 1, after: i + runs.length });
  });
  return runs.map((r) => (
    <span key={r.row} className="lv-lionrun" aria-hidden="true"
      style={{ gridArea: `${r.row + 1} / ${r.col + 1} / ${r.row + 2} / ${r.col + 1 + r.n}`, "--run": `${(r.n + 1) * STRIDE}s`, "--wait": `${0.5 + r.after * STRIDE}s` } as CSSProperties}>
      <LionDance />
    </span>
  ));
}
