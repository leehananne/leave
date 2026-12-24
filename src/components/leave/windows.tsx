import Link from "next/link";
import { dowShort, fmtRange, num, oneDp, sgd, SOLO_PARTY, totalPrice, type Party, type RankedWindow } from "@/lib/domain";
import { Icon } from "@/components/ui/Icon";
import { Chip } from "@/components/ui";
import { RankSeal } from "./identity";
import { Journey, allianceNote, hours, legsOf } from "./journey";
import { AirlineChip, ArchetypeBadges, BookingSignal, KeyStats, LeavePips, PipLegend, SeasonIndicator, Sparkline, StaleChip, WeatherLine, allOfYou, confidenceLabel, eachLabel, specialNote } from "./data";

export function timesLine(w: RankedWindow): string {
  const out = w.departTime ? `Departs ${dowShort(w.depart)} ${w.departTime}` : `Departs ${dowShort(w.depart)}`;
  return w.returnTime ? `${out} · back ${dowShort(w.ret)} ${w.returnTime}` : out;
}

/** Shown to groups, and kept when it's being weighed but there's nothing to weigh, so the gap is explained. */
const showsWeather = (w: RankedWindow, party: Party) => (party.size > 1 && !!w.weather) || party.mild.length > 0;

/** "Birthday leave saves a day." */
function specialSaves(w: RankedWindow): string {
  const { special } = w.leave;
  const days = special.reduce((n, u) => n + u.days, 0);
  const name = special.length === 1 && special[0].name.length <= 14 ? special[0].name : "Special leave";
  return `${name} saves ${days === 1 ? "a day" : days === 0.5 ? "half a day" : `${num(days)} days`}`;
}

/** One ranked window as a card — the mobile form of a comparison column (WindowCard README). */
export function WindowCard({ w, whyHref, stale, party = SOLO_PARTY }: { w: RankedWindow; whyHref: string; stale?: string; party?: Party }) {
  const legs = legsOf(w);
  const alliance = legs && allianceNote(legs);
  return (
    <article className="sdw-window" role="tabpanel" id={`window-${w.rank}`} aria-label={fmtRange(w.depart, w.ret)} style={{ padding: 18 }}>
      <header className="sdw-window__head" style={{ paddingBottom: 12 }}>
        <div>
          <h2 className="sdw-window__dates">{fmtRange(w.depart, w.ret)}</h2>
          <div className="sdw-window__sub">{timesLine(w)}</div>
        </div>
      </header>
      <KeyStats w={w} people={party.size} priceSub={stale ? <span style={{ color: "var(--stale-fg)", fontWeight: 500 }}>{stale}</span> : undefined} />
      <div className="sdw-row" style={{ padding: "12px 0 4px" }}>
        {stale ? <StaleChip label={stale} /> : <BookingSignal signal={w.signal} />}
        <ArchetypeBadges archetypes={w.archetypes} bagsExtra={w.bagsExtra} />
      </div>
      <div className="sdw-window__row">
        <span className="sdw-window__label">
          {legs ? <>Flight out<br /><span style={{ fontWeight: 400 }}>{w.stops} stops<br />{hours(w.flightMinutes)} total</span></> : "Flight"}
        </span>
        {legs ? <Journey segments={legs} /> : <AirlineChip w={w} />}
      </div>
      {alliance && (
        <div className="sdw-window__row">
          <span className="sdw-window__label">Alliance</span>
          <span style={{ font: "500 14px/20px var(--font-sans)" }}>{alliance}</span>
        </div>
      )}
      <div className="sdw-window__row">
        <span className="sdw-window__label">Leave days</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <LeavePips days={w.leave.days} />
          {w.leave.special.length > 0 && <PipLegend days={w.leave.days} />}
          {w.leave.holidaysPending && <Chip kind="stale" icon="clock">Holidays not out yet</Chip>}
        </span>
      </div>
      <div className="sdw-window__row">
        <span className="sdw-window__label">Season</span>
        <SeasonIndicator score={w.season} note={w.seasonNote} />
      </div>
      {showsWeather(w, party) && (
        <div className="sdw-window__row">
          <span className="sdw-window__label">Weather</span>
          <WeatherLine weather={w.weather} mild={party.mild} />
        </div>
      )}
      <Link href={whyHref} scroll={false} className="sdw-window__row" style={{ alignItems: "center" }}>
        <span className="sdw-window__label">Why this rank</span>
        <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", font: "500 14px/20px var(--font-sans)" }}>
          {w.leave.special.length ? <span>{specialSaves(w)}</span> : <span>Effective cost {sgd(w.cost)}{party.size > 1 && " a person"}</span>}
          <Icon name="chevron-right" />
        </span>
      </Link>
    </article>
  );
}

/** No.1 / No.2 / No.3 selector above the mobile window card. */
export function RankTabs({ windows, selected, hrefFor }: { windows: RankedWindow[]; selected: number; hrefFor: (rank: number) => string }) {
  return (
    <div className="lv-ranktabs" role="tablist" aria-label="Top 3 windows">
      {windows.map((w) => {
        const sel = w.rank === selected;
        const lead = w.rank === 1;
        return (
          <Link
            key={w.key} href={hrefFor(w.rank)} replace scroll={false} role="tab" aria-selected={sel} aria-controls={`window-${w.rank}`}
            className="lv-ranktab"
            style={{
              background: sel ? (lead ? "var(--accent)" : "var(--surface-inverse)") : "var(--surface)",
              color: sel ? (lead ? "var(--on-accent)" : "var(--on-inverse)") : "var(--ink)",
            }}
          >
            <span style={{ font: "italic 400 18px/1 var(--font-display)" }}>No.{w.rank}</span>
            <span style={{ font: "500 12px/16px var(--font-sans)", fontVariantNumeric: "tabular-nums" }}>{sgd(w.price, w.confidence === "indicative")}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** The trip-detail hero on tablet and desktop: a real table, three window columns (ComparisonTable README). */
export function ComparisonTable({ trip, windows, whyHref, stale, party = SOLO_PARTY }: { trip: string; windows: RankedWindow[]; whyHref: string; stale?: string; party?: Party }) {
  const lead = (w: RankedWindow) => (w.rank === 1 ? "is-lead" : undefined);
  const big = (v: string, unit?: string, pre?: string, dashed?: boolean) => (
    <div className="lv-big" style={dashed ? { textDecoration: "underline dashed var(--line-strong) 1.5px", textUnderlineOffset: 6 } : undefined}>
      {pre && <small>{pre}</small>}{v}{unit && <> <small>{unit}</small></>}
    </div>
  );
  const runnerUp = windows[1];
  const group = party.size > 1;
  return (
    <div className="sdw-compare">
      <table style={{ minWidth: 640 }}>
        <caption className="sdw-sr">Top {windows.length} windows for {trip}</caption>
        <thead>
          <tr>
            <th scope="col"><span className="overline sdw-muted">Top 3</span></th>
            {windows.map((w) => (
              <th scope="col" key={w.key} className={lead(w)}>
                <div className="sdw-compare__col">
                  <RankSeal rank={w.rank} />
                  <div>
                    <div className="display-s">{fmtRange(w.depart, w.ret)}</div>
                    <div className="caption sdw-muted">{w.departTime ? `Departs ${dowShort(w.depart)} ${w.departTime}` : ""}</div>
                  </div>
                </div>
              </th>
            ))}
            {windows.length < 3 && <th scope="col"><span className="caption sdw-muted">No other window fits</span></th>}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{group ? allOfYou(party.size) : "Price"}</th>
            {windows.map((w) => {
              const ind = w.confidence === "indicative";
              return (
                <td key={w.key} className={lead(w)}>
                  {big(Math.round(w.price).toLocaleString("en-SG"), undefined, ind ? "~S$" : "S$", ind)}
                  {group && <div className="caption sdw-muted" style={{ marginTop: 4 }}>{eachLabel(w, party.size)}</div>}
                  {stale ? (
                    <div style={{ marginTop: 8 }}><StaleChip label={stale} /></div>
                  ) : ind ? (
                    <div className="caption sdw-muted" style={{ marginTop: 4 }}>{confidenceLabel(w)}</div>
                  ) : (
                    <div style={{ marginTop: 8 }}><BookingSignal signal={w.signal} /></div>
                  )}
                </td>
              );
            })}
          </tr>
          <tr>
            <th scope="row">Days off</th>
            {windows.map((w) => <td key={w.key} className={lead(w)}>{big(String(w.leave.daysOff), "days")}</td>)}
          </tr>
          <tr>
            <th scope="row">{group ? "Your leave" : "Leave"}</th>
            {windows.map((w) => (
              <td key={w.key} className={lead(w)}>
                {big(num(w.leave.leaveDays), w.leave.leaveDays === 1 ? "day" : "days")}
                <div className="caption sdw-muted">{specialNote(w.leave) ?? (w.leave.leaveDays === 0 ? "Holidays + weekends" : `${oneDp(w.leave.efficiency)} days off per leave day`)}</div>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Why it's here</th>
            {windows.map((w) => <td key={w.key} className={lead(w)}><div className="sdw-row"><ArchetypeBadges archetypes={w.archetypes} bagsExtra={w.bagsExtra} /></div></td>)}
          </tr>
          <tr>
            <th scope="row">Flight</th>
            {windows.map((w) => {
              const legs = legsOf(w);
              return (
                <td key={w.key} className={lead(w)}>
                  {legs ? (
                    <>
                      <div className="caption sdw-muted" style={{ marginBottom: 8 }}>{w.stops} stops · {hours(w.flightMinutes)} total</div>
                      <Journey segments={legs} />
                      {allianceNote(legs) && <div className="caption sdw-muted" style={{ marginTop: 8 }}>{allianceNote(legs)}</div>}
                    </>
                  ) : <AirlineChip w={w} />}
                </td>
              );
            })}
          </tr>
          <tr>
            <th scope="row">Season</th>
            {windows.map((w) => <td key={w.key} className={lead(w)}><SeasonIndicator score={w.season} note={w.seasonNote} /></td>)}
          </tr>
          {windows.some((w) => showsWeather(w, party)) && (
            <tr>
              <th scope="row">Weather</th>
              {windows.map((w) => <td key={w.key} className={lead(w)}><WeatherLine weather={w.weather} mild={party.mild} /></td>)}
            </tr>
          )}
          <tr>
            <th scope="row">Price trend</th>
            {windows.map((w) => <td key={w.key} className={lead(w)}><Sparkline points={w.history} width={120} /></td>)}
          </tr>
          <tr>
            <th scope="row">Effective cost{group && " a person"}</th>
            {windows.map((w) => (
              <td key={w.key} className={lead(w)}>
                <div style={{ font: "600 15px/20px var(--font-sans)", fontVariantNumeric: "tabular-nums" }}>{sgd(w.cost)}</div>
                {w.rank === 1 && runnerUp ? (
                  <Link href={whyHref} scroll={false} style={{ textDecoration: "underline", font: "400 13px/18px var(--font-sans)" }}>
                    {sgd(runnerUp.cost - w.cost)} ahead of No.2
                  </Link>
                ) : (
                  <Link href={whyHref} scroll={false} className="caption sdw-muted" style={{ textDecoration: "underline" }}>Why this rank</Link>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function priceLabel(w: RankedWindow) {
  return sgd(totalPrice(w), w.confidence === "indicative");
}
