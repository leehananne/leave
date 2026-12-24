"use client";

import { useMemo } from "react";
import { dayWord, DEFAULT_SETTINGS, fmtRange, num, sgd, totalPrice } from "@/lib/domain";
import { getSampleTrip } from "@/lib/data/repo";
import { useSettings } from "@/lib/settings-store";
import { useRanking } from "@/lib/use-trips";
import { SubPage } from "@/components/leave/settings";
import { Slider } from "@/components/ui";

/** Settings · what a leave day and the right season are worth, with a sample trip re-ranked as they change (R9). */
export default function WhatMattersPage() {
  const { settings: s, update } = useSettings();
  const preview = useMemo(() => getSampleTrip("japan")!, []);
  const { top } = useRanking(preview);
  const { lambda, mu } = DEFAULT_SETTINGS;
  const changed = s.lambda !== lambda || s.mu !== mu;
  return (
    <SubPage title="What matters to you" sub="We use this to pick your top 3 dates."
      right={<button type="button" className="sdw-topbar__link lv-textbtn" disabled={!changed} onClick={() => update({ lambda, mu })}>Reset</button>}>
      <div className="lv-box lv-worth">
        <Slider id="lam" label="A day of leave is worth" value={s.lambda} min={0} max={500} step={25} format={(v) => sgd(v)} onChange={(v) => update({ lambda: v })} />
        <div className="lv-worth__ends"><span>Cheaper flights</span><span>Fewer leave days</span></div>
      </div>
      <div className="lv-box lv-worth">
        <Slider id="mu" label="The right season is worth" value={s.mu} min={0} max={1200} step={50} format={(v) => sgd(v)} onChange={(v) => update({ mu: v })} />
        <div className="lv-worth__ends"><span>Cheaper flights</span><span>Better season</span></div>
      </div>
      <section className="lv-grp" aria-labelledby="pv">
        <h2 id="pv">With these, an example Japan trip would be</h2>
        <ol className="lv-box lv-worth__top" aria-live="polite">
          {top.map((w) => (
            <li key={w.key} className="lv-setrow">
              <i>{w.rank}</i>
              <span>{fmtRange(w.depart, w.ret)}<small className="lv-ellipsis">{num(w.leave.leaveDays)} leave {dayWord(w.leave.leaveDays)} · {w.seasonNote}</small></span>
              <strong>{sgd(totalPrice(w))}</strong>
            </li>
          ))}
        </ol>
      </section>
    </SubPage>
  );
}
