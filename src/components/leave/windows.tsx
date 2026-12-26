import Link from "next/link";
import { amount, dowShort, fmtRange, num, sgd, SOLO_PARTY, type Party, type RankedWindow } from "@/lib/domain";
import { Icon } from "@/components/ui/Icon";
import { Chip } from "@/components/ui";
import { RankSeal } from "./identity";
import { Journey, allianceNote, hours, legsOf } from "./journey";
import { AirlineChip, ArchetypeBadges, BookingSignal, KeyStats, LeavePips, PipLegend, SeasonLine, Sparkline, StaleChip, WeatherLine, allOfYou, ESTIMATE_LABEL, eachLabel, leaveNote } from "./data";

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

/** "S$123 ahead of No.2" (for a group, a person), or how far behind No.1. The gap is what ranks them, so it's the number worth showing. */
function rankGap(w: RankedWindow, windows: RankedWindow[], party: Party): string | undefined {
  const [first, second] = windows, each = party.size > 1 ? " a person" : "";
  if (w.rank === 1) return second && `${sgd(second.cost - w.cost)}${each} ahead of No.2`;
  return `${sgd(w.cost - first.cost)}${each} behind No.1`;
}

/** One ranked window as a card — the mobile form of a comparison column (WindowCard README). */
export function WindowCard({ w, windows, whyHref, stale, party = SOLO_PARTY }: { w: RankedWindow; windows: RankedWindow[]; whyHref: string; stale?: string; party?: Party }) {
  const legs = legsOf(w);
  const alliance = legs && allianceNote(legs);
  const gap = rankGap(w, windows, party);
  const signal = party.size > 1 && !stale && w.signal; // alone, it's under the price
  return (
    <article className="sdw-window" role="tabpanel" id={`window-${w.rank}`} aria-label={fmtRange(w.depart, w.ret)} style={{ padding: 18 }}>
      <header className="sdw-window__head" style={{ paddingBottom: 12 }}>
        <div>
          <h2 className="sdw-window__dates">{fmtRange(w.depart, w.ret)}</h2>
          <div className="sdw-window__sub">{timesLine(w)}</div>
        </div>
      </header>
      <KeyStats w={w} people={party.size} priceSub={stale ? <span style={{ color: "var(--stale-fg)", fontWeight: 500 }}>{stale}</span> : undefined} />
      <div className="lv-badges">
        {signal && <BookingSignal signal={signal} />}
        <ArchetypeBadges w={w} />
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
          <PipLegend days={windows.flatMap((x) => x.leave.days)} w={w} />
          {w.leave.holidaysPending && <Chip kind="stale" icon="clock">Holidays not out yet</Chip>}
        </span>
      </div>
      <div className="sdw-window__row">
        <span className="sdw-window__label">Season</span>
        <SeasonLine w={w} />
      </div>
      {showsWeather(w, party) && (
        <div className="sdw-window__row">
          <span className="sdw-window__label">Weather</span>
          <WeatherLine weather={w.weather} mild={party.mild} />
        </div>
      )}
      {gap && (
        <Link href={whyHref} scroll={false} className="sdw-window__row" style={{ alignItems: "center" }}>
          <span className="sdw-window__label">Why this rank</span>
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", font: "500 14px/20px var(--font-sans)" }}>
            <span>{w.leave.special.length ? specialSaves(w) : gap}</span>
            <Icon name="chevron-right" />
          </span>
        </Link>
      )}
    </article>
  );
}

/** No.1 / No.2 / No.3 selector above the mobile window card. */
export function RankTabs({ windows, selected, hrefFor }: { windows: RankedWindow[]; selected: number; hrefFor: (rank: number) => string }) {
  return (
    <div className="lv-ranktabs" role="tablist" aria-label="Top 3 dates">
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

/** The trip-detail hero from 1024px: a real table, three window columns (ComparisonTable README). */
export function ComparisonTable({ trip, windows, whyHref, stale, party = SOLO_PARTY }: { trip: string; windows: RankedWindow[]; whyHref: string; stale?: string; party?: Party }) {
  const lead = (w: RankedWindow) => (w.rank === 1 ? "is-lead" : undefined);
  const big = (v: string, unit?: string, pre?: string, dashed?: boolean) => (
    <div className="lv-big" style={dashed ? { textDecoration: "underline dashed var(--line-strong) 1.5px", textUnderlineOffset: 6 } : undefined}>
      {pre && <small>{pre}</small>}{v}{unit && <> <small>{unit}</small></>}
    </div>
  );
  const group = party.size > 1;
  return (
    <div className="sdw-compare">
      <table>
        <caption className="sdw-sr">Top {windows.length} dates for {trip}</caption>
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
            {windows.length < 3 && <th scope="col"><span className="caption sdw-muted">No other dates fit</span></th>}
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
                    <div className="caption sdw-muted" style={{ marginTop: 4 }}>{ESTIMATE_LABEL}</div>
                  ) : (
                    <div style={{ marginTop: 8 }}><BookingSignal signal={w.signal} /></div>
                  )}
                </td>
              );
            })}
          </tr>
          <tr>
            <th scope="row">Away</th>
            {windows.map((w) => (
              <td key={w.key} className={lead(w)}>
                {big(String(w.leave.daysOff), "days")}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">{group ? "Your leave" : "Leave"}</th>
            {windows.map((w) => (
              <td key={w.key} className={lead(w)}>
                {big(num(w.leave.leaveDays), w.leave.leaveDays === 1 ? "day" : "days")}
                <div className="caption sdw-muted">{leaveNote(w.leave)}</div>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Leave days</th>
            {windows.map((w) => (
              <td key={w.key} className={lead(w)}>
                <div className="lv-daystrip"><LeavePips days={w.leave.days} /><PipLegend days={w.leave.days} w={w} /></div>
                {w.leave.holidaysPending && <div style={{ marginTop: 8 }}><Chip kind="stale" icon="clock">Holidays not out yet</Chip></div>}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Best for</th>
            {windows.map((w) => <td key={w.key} className={lead(w)}><div className="sdw-row"><ArchetypeBadges w={w} /></div></td>)}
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
            {windows.map((w) => <td key={w.key} className={lead(w)}><SeasonLine w={w} /></td>)}
          </tr>
          {windows.some((w) => showsWeather(w, party)) && (
            <tr>
              <th scope="row">Weather</th>
              {windows.map((w) => <td key={w.key} className={lead(w)}><WeatherLine weather={w.weather} mild={party.mild} /></td>)}
            </tr>
          )}
          <tr>
            <th scope="row">Last 30 days</th>
            {windows.map((w) => <td key={w.key} className={lead(w)}><Sparkline points={w.history} width={120} /></td>)}
          </tr>
          <tr>
            <th scope="row">Score{group && ", each"}<div className="caption sdw-muted">Lower wins</div></th>
            {windows.map((w) => (
              <td key={w.key} className={lead(w)}>
                <div style={{ font: "600 15px/20px var(--font-sans)", fontVariantNumeric: "tabular-nums" }}>{amount(w.cost)}</div>
                {windows.length > 1 && (
                  <Link href={whyHref} scroll={false} className="caption sdw-muted" style={{ textDecoration: "underline" }}>{rankGap(w, windows, party)}</Link>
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
  return sgd(w.price, w.confidence === "indicative");
}
