"use client";

import { useState } from "react";
import { AIRLINE_REGIONS, AIRLINES, ALLIANCES, type Airline, type Alliance } from "@/lib/domain";
import { useSettings } from "@/lib/settings-store";

/** The airline's logo, or its code when there isn't one. The name is always written next to it. */
export function AirlineLogo({ code, size = 32 }: { code: string; size?: number }) {
  if (!AIRLINES[code]) return <span className="sdw-airline__mono" aria-hidden="true">{code}</span>;
  return <span className="lv-logo" style={{ width: size, height: size, backgroundImage: `url(/airlines/${code}.png)` }} aria-hidden="true" />;
}

const note = (a: Airline) => [a.alliance ?? (a.bagsExtra ? "Bags extra" : "No alliance"), a.includes && `incl. ${a.includes}`].filter(Boolean).join(", ");

/**
 * The airlines someone would fly, all off to begin with (D-021): onboarding's last step, and Settings. A tile looks
 * the same size on or off, so nothing moves when it's tapped.
 */
export function AirlinePicker() {
  const { settings: s, update } = useSettings();
  const [alliance, setAlliance] = useState<Alliance>();
  const regions = AIRLINE_REGIONS.map((r) => ({ ...r, airlines: r.airlines.filter((a) => !alliance || a.alliance === alliance) })).filter((r) => r.airlines.length);
  const shown = regions.flatMap((r) => r.airlines.map((a) => a.code));
  const on = shown.filter((c) => s.allowlist.includes(c)).length, all = on === shown.length;
  const others = s.allowlist.filter((c) => !shown.includes(c));
  const toggle = (code: string) =>
    update({ allowlist: s.allowlist.includes(code) ? s.allowlist.filter((c) => c !== code) : [...s.allowlist, code] });

  return (
    <div className="lv-airlines">
      <p className="sdw-muted lv-airlines__intro">
        I only show flights where every leg is flown by an airline you pick. Have miles or status? Filter by alliance.
      </p>
      <div className="lv-airlines__bar">
        <div className="lv-airlines__filters" role="group" aria-label="Alliance">
          {[undefined, ...ALLIANCES].map((a) => (
            <button key={a ?? "all"} type="button" aria-pressed={alliance === a} onClick={() => setAlliance(a)}>{a ?? "All"}</button>
          ))}
        </div>
        <div className="lv-airlines__count">
          <span aria-live="polite">{on} of {shown.length} {alliance ? `in ${alliance}` : "airlines"}</span>
          <button type="button" onClick={() => update({ allowlist: all ? others : [...others, ...shown] })}>Turn all {all ? "off" : "on"}</button>
        </div>
      </div>
      {regions.map((r) => (
        <section key={r.region} aria-label={r.region}>
          <h2>{r.region}</h2>
          <div className="lv-airlines__grid">
            {r.airlines.map((a) => (
              <button key={a.code} type="button" className="lv-airline-pick" aria-pressed={s.allowlist.includes(a.code)} onClick={() => toggle(a.code)}>
                <AirlineLogo code={a.code} size={34} />
                <span className="lv-airline-pick__text">
                  <span className="lv-airline-pick__name">{a.name}</span>
                  <span className="lv-airline-pick__note">{note(a)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
