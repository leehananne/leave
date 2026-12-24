"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  addDays, airlineName, eachDay, fmtDate, isWeekend, leaveFor, monthShort, num, sgd, toDate, totalPrice, weekday, windowKey, windowsFor, type ISODate,
} from "@/lib/domain";
import type { Trip } from "@/lib/data/types";
import { TripGate } from "@/components/leave/trip-gate";
import { peopleOn } from "@/components/leave/trips";
import { useRanking, useTripSettings } from "@/lib/use-trips";
import { Segmented, TopBar } from "@/components/ui";

const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Screen 8 · Calendar heat-strip: each day shows the cheapest window departing then (P1 "all windows"). */
export function CalendarScreen({ id }: { id: string }) {
  return <TripGate id={id}>{(trip) => <Calendar trip={trip} />}</TripGate>;
}

function Calendar({ trip }: { trip: Trip }) {
  const settings = useTripSettings();
  const { top } = useRanking(trip);

  // Cheapest known price per departure day: screened calendar prices, overridden by priced itineraries.
  const cheapest = useMemo(() => {
    const m = new Map<ISODate, number>(Object.entries(trip.screen ?? {}));
    for (const w of trip.priced) m.set(w.depart, Math.min(m.get(w.depart) ?? Infinity, totalPrice(w)));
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
  const searched = useMemo(() => new Set(windowsFor(trip).filter((w) => cheapest.has(w.depart)).map(windowKey)), [trip, cheapest]);
  const priceLabel = peopleOn(trip) > 1 ? `Price for ${peopleOn(trip)}` : "Price";

  // Windows departing the selected day, one per trip length.
  const rows = trip.lengths.map((len) => {
    const ret = addDays(sel, len - 1);
    const priced = trip.priced.find((w) => w.depart === sel && w.ret === ret);
    const ranked = top.find((w) => w.depart === sel && w.ret === ret);
    const screen = trip.screen?.[sel];
    // Screening assumes an evening departure is available (ranking-algorithm.md §2), so leave is optimistic.
    const leave = leaveFor({ depart: sel, ret, departTime: priced?.departTime ?? "19:00" }, settings).leaveDays;
    const price = priced ? sgd(totalPrice(priced), priced.confidence === "indicative") : screen ? sgd(screen, true) : "—";
    const tag = ranked ? `No.${ranked.rank} · ${airlineName(ranked.carrier)}` : priced ? `${airlineName(priced.carrier)} · not in top 3` : "Indicative · not in top 3";
    return { len, ret, leave, price, tag, ranked: !!ranked };
  }).filter((r) => searched.has(windowKey({ depart: sel, ret: r.ret })));

  return (
    // Phones: one screen. The month grid stays put; the selected day's windows scroll inside the sheet if they must.
    <div className="lv-page lv-page--tight lv-fit-m lv-calpage">
      <TopBar back={{ href: `/trips/${trip.id}`, label: trip.name }} right={<span className="caption sdw-muted">{searched.size} windows</span>} />
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h1 className="display-l" style={{ margin: 0 }}>{MONTH_LONG[m]}</h1>
        {months.length > 1 && (
          <Segmented label="Month" value={month} onChange={setMonth}
            options={months.map((o) => ({ value: `${o.y}-${o.m}`, label: monthShort(o.m) }))} />
        )}
      </div>
      <p className="caption sdw-muted lv-calpage__hint" style={{ margin: 0 }}>Each day shows the cheapest window that departs then. Tap a day.</p>

      <div className="lv-cal" aria-hidden="true">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="lv-cal__dow">{d}</span>)}
      </div>
      <div className="lv-cal" role="group" aria-label={`Departure days, ${MONTH_LONG[m]} ${y}`}>
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const d = addDays(first, i);
          const p = cheapest.get(d);
          const lv = p != null ? level(p) : 0;
          const r = rankOn.get(d);
          const we = isWeekend(d);
          const out = d < trip.earliest || d > trip.latest;
          return (
            <button
              key={d} type="button" className={`lv-day ${we ? "lv-day--we" : ""}`} aria-pressed={d === sel} disabled={out || p == null}
              onClick={() => setSel(d)}
              aria-label={`${fmtDate(d)}${lv ? `, cost level ${lv} of 5` : ", no price yet"}${r ? `, top 3 window No.${r} starts` : ""}${we ? ", weekend" : ""}`}
            >
              <span>{i + 1}</span>
              <span className="lv-day__bar" style={{ background: lv ? `var(--heat-${lv})` : "transparent" }} />
              {r && <span className={`lv-day__rank ${r === 1 ? "lv-day__rank--1" : ""}`}>{r}</span>}
            </button>
          );
        })}
      </div>

      <div className="sdw-legend" style={{ justifyContent: "space-between" }}>
        <span>Cheap <span className="sdw-heat__scale" aria-hidden="true"><i className="h1" /><i className="h2" /><i className="h3" /><i className="h4" /><i className="h5" /></span> Dear</span>
        <span><span style={{ width: 12, height: 12, borderRadius: 3, background: "var(--surface-sunken)" }} />Weekend</span>
        <span>① Top 3 start</span>
      </div>

      <section className="lv-daysheet" aria-live="polite" aria-label="Windows departing on the selected day">
        <span className="sdw-sheet__grab lv-only-mobile" aria-hidden="true" style={{ position: "static", display: "block", margin: "0 auto 10px" }} />
        <h2 className="title" style={{ margin: "0 0 10px" }}>Departing {fmtDate(sel)}</h2>
        <div className="lv-daysheet__list">
          {rows.map((r) => (
            r.ranked ? (
              <Link key={r.len} href={`/trips/${trip.id}?w=${top.find((w) => w.depart === sel)!.rank}`} className="lv-winrow">
              <span style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ font: "500 14px/18px var(--font-sans)" }}>{fmtDate(sel).replace(/ \w+$/, "")} – {fmtDate(r.ret)}</span>
                <span className="caption sdw-muted">{r.tag}</span>
              </span>
              <span style={{ textAlign: "right" }}><span className="caption sdw-muted" style={{ display: "block" }}>{priceLabel}</span><strong>{r.price}</strong></span>
              <span style={{ textAlign: "right" }}><span className="caption sdw-muted" style={{ display: "block" }}>Off</span><strong>{r.len} d</strong></span>
              <span style={{ textAlign: "right" }}><span className="caption sdw-muted" style={{ display: "block" }}>Leave</span><strong>{num(r.leave)} d</strong></span>
              </Link>
            ) : (
              <div key={r.len} className="lv-winrow">
              <span style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ font: "500 14px/18px var(--font-sans)" }}>{fmtDate(sel).replace(/ \w+$/, "")} – {fmtDate(r.ret)}</span>
                <span className="caption sdw-muted">{r.tag}</span>
              </span>
              <span style={{ textAlign: "right" }}><span className="caption sdw-muted" style={{ display: "block" }}>{priceLabel}</span><strong>{r.price}</strong></span>
              <span style={{ textAlign: "right" }}><span className="caption sdw-muted" style={{ display: "block" }}>Off</span><strong>{r.len} d</strong></span>
              <span style={{ textAlign: "right" }}><span className="caption sdw-muted" style={{ display: "block" }}>Leave</span><strong>{num(r.leave)} d</strong></span>
              </div>
            )
          ))}
        </div>
      </section>
    </div>
  );
}
