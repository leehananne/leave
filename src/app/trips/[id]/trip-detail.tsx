"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ago, companionsOf, compare, dayWord, fmtRange, harshness, isStale, monthShort, nameList, num, partyOf, sgd, toDate, toISO, widenedNote, type CostComponents, type Party, type RankedWindow, type Settings } from "@/lib/domain";
import { goalsOf } from "@/lib/data/goals";
import { ACTIVITY_HUE, ACTIVITY_ICON, ACTIVITY_LABEL, goalsLabel, tripHue } from "@/lib/data/repo";
import { isPast, isWatched } from "@/lib/data/bookings";
import { googleFlightsLink, whoFlies } from "@/lib/data/booking-link";
import { BookingSheet } from "@/components/leave/booking-sheet";
import { Ticket } from "@/components/leave/ticket";
import { TripGate } from "@/components/leave/trip-gate";
import { useTripStore } from "@/lib/trips-store";
import { useFareRun, type FareRun } from "@/lib/fare-run";
import { windowsOnSale } from "@/lib/fares/refresh";
import type { Trip } from "@/lib/data/types";
import { usePeople } from "@/lib/people-store";
import { useSettings } from "@/lib/settings-store";
import { useRanking } from "@/lib/use-trips";
import { useNow } from "@/lib/use-now";
import { Banner, Button, Doodle, Icon, LinkButton, Sheet, Switch, TopBar, useToast } from "@/components/ui";
import { ActivitySticker, DestinationStamp, RankSeal } from "@/components/leave/identity";
import { COMPONENT_LABEL, ScoreBreakdown } from "@/components/leave/data";
import { HomePointer } from "@/components/leave/home-pointer";
import { NoAirline } from "@/components/leave/no-airline";
import { DidYouBook, leftToBook } from "@/components/leave/did-you-book";
import { ComparisonTable, RankTabs, WindowCard } from "@/components/leave/windows";
import { AvatarStack, PrefRow } from "@/components/leave/people";
import { flightsLabel, lengthLabel, rangeLabel } from "@/components/leave/trips";

/** `booked` marks a window as booked; `booking` edits what was booked. */
export type TripSheet = "why" | "manage" | "booked" | "booking";

/** Screen 4 (one window at a time) and, from 1024px, 13 (three side by side): the top-3 comparison is the hero. */
export function TripDetail({ id, selected, sheet }: { id: string; selected: number; sheet?: TripSheet }) {
  return (
    <TripGate id={id}>
      {(trip) => (isWatched(trip) ? <Detail trip={trip} selected={selected} sheet={sheet} /> : <BookedDetail trip={trip} sheet={sheet} />)}
    </TripGate>
  );
}

function Detail({ trip, selected, sheet }: { trip: Trip; selected: number; sheet?: TripSheet }) {
  const now = useNow();
  const { settings } = useSettings();
  const { top } = useRanking(trip);
  const { others } = usePeople();
  const party = partyOf(trip, others);
  const toast = useToast();
  const router = useRouter();
  const { trips, checkPrices, setPaused } = useTripStore();
  const run = useFareRun(trip);
  const checking = run.phase === "starting" || run.phase === "running";
  const base = `/trips/${trip.id}`;
  const recheck = () => {
    void checkPrices(trip.id);
    router.push(`${base}/finding`);
  };
  const stale = trip.fetchedAt && isStale(trip.fetchedAt, now) ? ago(trip.fetchedAt, now).replace(" ago", " old") : undefined;
  const sel = top.find((w) => w.rank === selected) ?? top[0];
  const hrefFor = (rank: number) => (rank === 1 ? base : `${base}?w=${rank}`);
  const whyHref = `${base}?${selected > 1 ? `w=${selected}&` : ""}sheet=why`;
  const closeHref = selected > 1 ? `${base}?w=${selected}` : base;

  return (
    <div className="lv-detail-wrap">
      {/* Phones: one screen. Header, No.1/2/3 tabs and Book stay put; the window card scrolls inside itself if it must. */}
      <div className="lv-page lv-page--wide lv-detail lv-fit-m">
        <TopBar
          back={{ href: "/", label: "Trips", home: true }}
          right={<Link className="sdw-topbar__link lv-manage" href={`${base}?${selected > 1 ? `w=${selected}&` : ""}sheet=manage`} scroll={false}>Manage</Link>}
        />

        <div className="lv-detail__top">
          <TripHeader trip={trip} updated={trip.fetchedAt ? ago(trip.fetchedAt, now) : undefined} stale={!!stale} saved={top.length === 0 && !!trip.airlineIdeas?.length} />
          {top.length > 0 && (
            <div className="sdw-seg lv-from-lg" role="group" aria-label="View">
              <span className="sdw-seg__item" aria-selected="true">Top 3</span>
              <Link className="sdw-seg__item" href={`${base}/calendar`}>Calendar</Link>
            </div>
          )}
        </div>

        {trip.status === "paused" && (
          <Banner kind="info" icon="circle-pause"
            action={<Button variant="secondary" size="sm" onClick={async () => { if (!(await setPaused(trip.id, false))) toast.show(SAVE_FAILED); }}>Resume</Button>}>
            Price checks are off.
          </Banner>
        )}

        {trip.status !== "paused" && trip.refreshError && stale && (
          <Banner kind="stale" icon="clock" title={`Prices are ${stale}`}
            action={<Button onClick={recheck}>Retry</Button>}>
            {trip.refreshError}
          </Banner>
        )}

        {top.length === 0 && (!trip.fetchedAt || checking) ? (
          <AwaitingFares trip={trip} run={run} onCheck={recheck} />
        ) : top.length === 0 && trip.airlineIdeas?.length ? (
          <NoAirline trip={trip} ideas={trip.airlineIdeas} onError={toast.show} />
        ) : top.length === 0 ? (
          <NoFares trip={trip} onCheck={recheck} onError={toast.show} />
        ) : (
          <>
            {trip.widenedStops && (
              <Banner kind="info" icon="route">{widenedNote(trip.maxStops, trip.widenedStops)}</Banner>
            )}
            {/* < 1024 px: one window card at a time, behind No.1/2/3 tabs */}
            <div className="lv-below-lg lv-detail__mobile">
              <RankTabs windows={top} selected={sel.rank} hrefFor={hrefFor} />
              <WindowCard w={sel} windows={top} whyHref={whyHref} stale={stale} party={party} />
            </div>

            {/* ≥ 1024 px: the comparison table */}
            <div className="lv-from-lg">
              <ComparisonTable trip={trip.name} windows={top} whyHref={`${base}?sheet=why`} stale={stale} party={party} />
            </div>

            <div className="lv-actionbar" style={party.size > 1 ? { flexWrap: "wrap" } : undefined}>
              <LinkButton href={`${base}/calendar`} variant="secondary" className="lv-below-lg" style={{ flex: 1 }}>All dates</LinkButton>
              <a className="sdw-btn sdw-btn--primary" style={{ flex: 2.1, padding: "0 12px" }} href={googleFlightsLink(trip, sel)} target="_blank" rel="noreferrer" onClick={() => leftToBook(trip.id, sel)}>
                Check on Google Flights
                <Icon name="arrow-up-right" />
              </a>
              {party.size > 1 && <p className="lv-actionbar__note">Set Google Flights to {whoFlies(trip.seats)} before you compare.</p>}
            </div>
          </>
        )}
      </div>

      <HomePointer ready={trips.length === 1 && top.length > 0 && !checking && !sheet} />
      {sheet === "why" && top.length > 1 && <WhySheet trip={trip} party={party} windows={top} focus={sel} settings={settings} closeHref={closeHref} onAction={toast.show} />}
      {sheet === "manage" && <ManageSheet trip={trip} bookedHref={`${base}?${selected > 1 ? `w=${selected}&` : ""}sheet=booked`} closeHref={closeHref} onAction={toast.show} />}
      {sheet === "booked" && <BookingSheet trip={trip} windows={top} focus={sel} closeHref={closeHref} onError={toast.show} />}
      <DidYouBook tripId={trip.id} windows={top} hidden={!!sheet} />
      {toast.node}
    </div>
  );
}

const SAVE_FAILED = "Couldn't save that. Check your connection and try again.";

/** Once booked, the trip is its ticket: no prices, no ranking. */
function BookedDetail({ trip, sheet }: { trip: Trip; sheet?: TripSheet }) {
  const { others } = usePeople();
  const { unbook } = useTripStore();
  const toast = useToast();
  const today = toISO(useNow());
  const past = isPast(trip, today);
  const base = `/trips/${trip.id}`;
  const list = past ? "past" : "booked";
  const going = companionsOf(trip, others);
  const undo = useConfirm(async () => {
    if (!(await unbook(trip.id))) toast.show(SAVE_FAILED);
  });
  const { confirming, deleting, del } = useDelete(trip, toast.show, `/trips?tab=${list}`);
  return (
    <div className="lv-page">
      <TopBar back={{ href: `/trips?tab=${list}`, label: past ? "Past" : "Booked", home: true }} />
      <h1 className="sdw-sr">{trip.name}</h1>
      <Ticket trip={trip} today={today} />
      {going.length > 0 && <p className="caption sdw-muted" style={{ margin: 0 }}>With {nameList(going)}</p>}
      <div>
        {trip.booking && (
          <Link className="lv-act" href={`${base}?sheet=booking`} scroll={false}>
            <span className="lv-act__ico"><Icon name="pencil" /></span>
            <span><b>Edit booking</b><small>Dates, flight, what you paid</small></span>
            <Icon name="chevron-right" />
          </Link>
        )}
        {!past && (
          <button type="button" className="lv-act" onClick={undo.ask} disabled={undo.busy} aria-live="polite">
            <span className="lv-act__ico"><Icon name="repeat" /></span>
            <span><b>{undo.confirming ? "Tap again to undo the booking" : "Undo booking"}</b><small>Returns its leave and watches prices</small></span>
            <span />
          </button>
        )}
        <DeleteAction trip={trip} confirming={confirming} deleting={deleting} del={del} />
      </div>
      {sheet === "booking" && trip.booking && <BookingSheet trip={trip} windows={[]} closeHref={base} onError={toast.show} />}
      {toast.node}
    </div>
  );
}

function TripHeader({ trip, updated, stale, saved }: { trip: Trip; updated?: string; stale: boolean; saved: boolean }) {
  const { me, others } = usePeople();
  const going = companionsOf(trip, others);
  const everyone = [me, ...going];
  return (
    <header style={{ display: "flex", gap: 16, alignItems: "center" }}>
      <DestinationStamp name={trip.name} localName={trip.localName} motif={ACTIVITY_ICON[trip.activity]} codes={trip.airports.filter((c) => c !== "NRT")}
        hue={tripHue(trip)} filled tilt style={{ width: 84, height: 100 }} motifSize={26} />
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 className="display-l" style={{ margin: 0 }}>{trip.name}</h1>
        {going.length > 0 && (
          <div className="lv-going">
            <AvatarStack people={everyone} max={4} />
            <span>{everyone.length > 4 ? `${everyone.length} people` : nameList(everyone)}</span>
          </div>
        )}
        <div className="lv-detail__what">
          <span className="lv-goal-icons">
            {goalsOf(trip).map((g, _, all) => <ActivitySticker key={g} label={ACTIVITY_LABEL[g]} icon={ACTIVITY_ICON[g]} hue={ACTIVITY_HUE[g]} iconOnly={all.length > 1} />)}
          </span>
          <span className="caption sdw-muted">{lengthLabel(trip)} · {rangeLabel(trip)}</span>
        </div>
        {saved ? (
          <span className="sdw-trip__updated" style={{ color: "var(--good-fg)", fontWeight: 500 }}><Icon name="check" size="sm" />Trip saved</span>
        ) : (
          <span className="sdw-trip__updated" style={stale ? { color: "var(--stale-fg)" } : undefined}>
            <Icon name={stale || !updated ? "clock" : "refresh-cw"} size="sm" />{updated ? `Updated ${updated}` : "Prices not checked yet"}
          </span>
        )}
      </div>
    </header>
  );
}

/** Nothing to rank, and no airline to suggest. The fare check has already tried 2 stops. */
function NoFares({ trip, onCheck, onError }: { trip: Trip; onCheck: () => void; onError: (m: string) => void }) {
  const { settings } = useSettings();
  const { confirming, deleting, del } = useDelete(trip, onError);
  const reason = trip.noFaresReason;
  // The check ran before any airline was picked.
  const picked = reason?.startsWith("Pick the airlines") && settings.allowlist.length > 0;
  const airlines = reason?.startsWith("Pick the airlines") || reason?.startsWith("None of your airlines");
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10, padding: "28px 0 4px" }}>
        <Doodle name="globe" size={120} />
        <h2 className="display-m" style={{ margin: "6px 0 0" }}>{reason ? noFaresTitle(reason) : "Nothing to rank"}</h2>
        <p className="sdw-muted" style={{ margin: 0, maxWidth: 310 }}>{reason ?? "Check prices to find your top 3."}</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 560 }}>
        {picked ? <Button variant="primary" block onClick={onCheck}>Find dates</Button>
          : airlines ? <LinkButton href="/settings/airlines" variant="primary" block>Pick airlines</LinkButton>
          : <Button variant="primary" block onClick={onCheck}>{reason ? "Check again" : "Check prices"}</Button>}
        <LinkButton href={`/trips/new?edit=${trip.id}`} variant="secondary" block>Edit trip</LinkButton>
        <Button variant="ghost" block onClick={del} disabled={deleting} aria-live="polite">
          {deleting ? "Deleting…" : confirming ? `Tap again to delete ${trip.name}` : "Delete trip"}
        </Button>
      </div>
    </>
  );
}

/** The heading over the job's reason for having nothing to rank (refresh.ts). */
function noFaresTitle(reason: string) {
  if (reason.startsWith("Not on sale")) return "Not on sale yet";
  if (reason.startsWith("No departures left")) return "No dates left to search";
  if (reason.startsWith("No school holidays left")) return "No school holidays left";
  if (reason.startsWith("All these dates need")) return "Over your leave limit";
  if (reason.startsWith("Pick the airlines")) return "Pick your airlines first";
  if (reason.startsWith("Google Flights shows no fares")) return "No fares found";
  return "None of your airlines go there";
}

/** Saved, but not priced yet: a run is going, failed, can't run here, or hasn't been asked for. */
function AwaitingFares({ trip, run, onCheck }: { trip: Trip; run: FareRun; onCheck: () => void }) {
  const windows = windowsOnSale(trip, toISO(useNow())).length;
  const searching = `${num(windows)} date options${trip.schoolHolidays ? " in the school holidays" : ""}, leaving ${rangeLabel(trip)}, into ${trip.airports.join(", ")}`;
  const busy = run.phase === "starting" || run.phase === "running";
  const [title, body] =
    busy ? ["Checking prices", `Searching ${searching}. This takes about a minute.`]
    : run.phase === "failed" || trip.refreshError ? ["The fare check stopped", `${run.message ?? trip.refreshError} Saved: ${searching}.`]
    : run.phase === "unavailable" ? ["Waiting for first prices", `Saved: ${searching}. ${run.message ?? "Fare checks aren't connected yet."}`]
    : ["Waiting for first prices", `Saved: ${searching}. Prices haven't been checked yet.`];
  const canCheck = !busy && run.phase !== "unavailable";
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10, padding: "28px 0 4px" }}>
        <Doodle name="globe" size={120} />
        <h2 className="display-m" style={{ margin: "6px 0 0" }}>{title}</h2>
        <p className="sdw-muted" role="status" style={{ margin: 0, maxWidth: 330 }}>{body}</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 560 }}>
        {busy && <LinkButton href={`/trips/${trip.id}/finding`} variant="primary" block>See progress</LinkButton>}
        {canCheck && <Button variant="primary" block onClick={onCheck}>{run.phase === "failed" || trip.refreshError ? "Try again" : "Check prices"}</Button>}
        <LinkButton href={`/trips/new?edit=${trip.id}`} variant="secondary" block>Edit trip</LinkButton>
        <LinkButton href="/" variant="ghost" block>Back to trips</LinkButton>
      </div>
    </>
  );
}

/** Sheet 9 · Why this ranking: every term is in dollars, so the trade-off reads as a sentence (R8). */
function WhySheet({ trip, party, windows, focus, settings, closeHref, onAction }: {
  trip: Trip; party: Party; windows: RankedWindow[]; focus: RankedWindow; settings: Settings; closeHref: string; onAction: (m: string) => void;
}) {
  const { others } = usePeople();
  const { setMildMonths } = useTripStore();
  const group = party.size > 1;
  const each = group ? " a person" : "";
  const a = focus.rank === 1 ? windows[0] : windows[focus.rank - 2];
  const b = focus.rank === 1 ? windows[1] : focus;
  const c = compare(a, b, settings);
  const scaleMax = Math.max(a.cost, b.cost);
  const close = c.costGap < 0.05 * a.cost;
  const dL = b.leave.leaveDays - a.leave.leaveDays;
  const dD = a.leave.daysOff - b.leave.daysOff;
  const reasons: string[] = [];
  const mild = nameList(party.mild);
  const heat = [a, b].some((w) => w.weather && harshness(w.weather).heat > 0);
  const cold = [a, b].some((w) => w.weather && harshness(w.weather).cold > 0);
  // Which way the weather is better: "cooler" only when heat is the trouble.
  const milder = heat && !cold ? "cooler" : cold && !heat ? "warmer" : "milder";
  const byWeather = (c.deltas.weather ?? 0) >= 0.5 && Object.values(c.deltas).every((d) => d <= c.deltas.weather!);
  const [ma, mb] = [a, b].map((w) => monthShort(toDate(w.depart).getUTCMonth()));
  const canFavour = partyOf({ ...trip, mildMonths: true }, others).mild;
  // Days away aren't scored, so they're only said to put extra leave in context.
  if (dL < 0 && dD > 0) reasons.push(`you're away ${num(dD)} ${dayWord(dD)} longer`);
  if (c.deltas.price > 0) reasons.push(`its fare is ${c.deltas.price > 200 ? "much " : ""}lower`);
  if ((c.deltas.weather ?? 0) >= 0.5) reasons.push(`it's ${milder} for ${mild}`);
  if (c.deltas.season > 0) reasons.push(a.seasonNote === "In season" && b.seasonNote !== "In season" ? "it lands in season" : "the season is better");
  if (dL > 0) reasons.push(`it saves ${group ? "you " : ""}${num(dL)} leave day${dL === 1 ? "" : "s"}`);
  const cost = dL < 0 ? `No.${a.rank} uses ${num(-dL)} more leave day${dL === -1 ? "" : "s"}, but ` : `No.${a.rank} wins because `;
  const leaveWord = group ? "Your leave" : "Leave";
  const easyFor = party.easy.length ? ` for ${nameList(party.easy)}` : "";
  const row = (k: keyof CostComponents, label: string) => {
    const d = c.deltas[k];
    if (d === undefined) return null;
    if (Math.abs(d) < 0.5 && k !== "stops") return null;
    const better = d > 0;
    return (
      <div className="lv-delta" key={k}>
        <i className={`sdw-swatch v-${k}`} />
        <span>{label}</span>
        <strong style={{ color: Math.abs(d) < 0.5 ? undefined : better ? "var(--good-fg)" : "var(--high-fg)" }}>
          {Math.abs(d) < 0.5 ? "even" : `${sgd(Math.abs(d))} ${k === "price" ? (better ? "cheaper" : "dearer") : better ? "better" : "more"}`}
        </strong>
      </div>
    );
  };
  return (
    <Sheet title="Why this ranking" closeHref={closeHref} labelId="why-title">
      <div>
        <p style={{ margin: 0, font: "400 24px/30px var(--font-display)" }}>
          {byWeather && ma !== mb ? <>{ma} beats {mb}: {milder} for {mild}.</> : (
            <>
              No.{a.rank} beats No.{b.rank} by{" "}
              <span style={{ fontFamily: "var(--font-sans)", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{sgd(c.costGap)}</span>{each}.
            </>
          )}
          {close ? " It's close." : ""}
        </p>
        <p className="sdw-muted" style={{ margin: "6px 0 0", fontSize: 14, lineHeight: "20px" }}>
          {cost}{reasons.length > 1 ? `${reasons.slice(0, -1).join(", ")} and ${reasons.at(-1)}` : reasons[0] ?? "it adds up to less"}.
        </p>
      </div>

      <div className="sdw-breakdown" style={{ gap: 10 }}>
        <p className="caption sdw-muted" style={{ margin: 0 }}>
          Lower wins. The score is the fare{each}, plus {sgd(settings.lambda)} for each leave day, plus season, {party.mild.length > 0 && "weather, "}stops and flight time.
        </p>
        {[a, b].map((w) => (
          <ScoreBreakdown key={w.key} w={w} scaleMax={scaleMax}
            title={<><RankSeal rank={w.rank} small />{fmtRange(w.depart, w.ret)}</>} />
        ))}
      </div>

      <div>
        <p className="overline sdw-muted" style={{ margin: "0 0 4px" }}>No.{a.rank} vs No.{b.rank}{group && ", per person"}</p>
        {row("price", group ? `Fare · ${sgd(a.components.price)} vs ${sgd(b.components.price)}` : COMPONENT_LABEL.price)}
        {row("leave", dL === 0 ? `${leaveWord} · same days` : `${leaveWord} · ${num(Math.abs(dL))} ${dL < 0 ? "more" : "fewer"} ${dayWord(Math.abs(dL))} × ${sgd(settings.lambda)}`)}
        {dD !== 0 && (
          <div className="lv-delta">
            <i className="sdw-swatch" style={{ background: "transparent" }} />
            <span>Days away · {num(a.leave.daysOff)} vs {num(b.leave.daysOff)}</span>
            <strong style={{ color: dD > 0 ? "var(--good-fg)" : undefined }}>{num(Math.abs(dD))} {dD > 0 ? "more" : "fewer"}</strong>
          </div>
        )}
        {row("season", `Season${a.seasonNote && b.seasonNote ? ` · ${a.seasonNote === b.seasonNote ? `both ${a.seasonNote.toLowerCase()}` : `${a.seasonNote.toLowerCase()} vs ${b.seasonNote.toLowerCase()}`}` : ""}`)}
        {row("weather", `${heat && !cold ? "Heat" : cold && !heat ? "Cold" : "Weather"} for ${mild}`)}
        {row("stops", `Stops${easyFor} · ${a.stops === b.stops ? `both ${a.stops}` : `${a.stops} vs ${b.stops}`}`)}
        {row("duration", `Flight time${easyFor}`)}
        {[a, b].some((w) => w.weather) && <p className="caption sdw-muted" style={{ margin: "8px 0 0" }}>A usual year, not a forecast. Climate data: Meteostat and NASA POWER.</p>}
      </div>

      {canFavour.length > 0 && (
        <PrefRow block id="mild-months" label="Favour milder months" note={`For ${nameList(canFavour)}, on this trip`} checked={party.mild.length > 0}
          onChange={async (on) => { if (!(await setMildMonths(trip.id, on))) onAction(SAVE_FAILED); }} />
      )}

      {c.flipLambda != null && (
        <Banner kind="info" icon="scale" title="What would flip it">
          If a leave day is worth {dL < 0 ? "more" : "less"} than <strong>{sgd(c.flipLambda)}</strong> to you, No.{b.rank} wins.
          <Link href="/settings/what-matters" className="lv-worth">Change what a leave day is worth</Link>
        </Banner>
      )}
      {c.flipLambda == null && <Link href="/settings/what-matters" className="lv-worth">Change what a leave day is worth</Link>}
    </Sheet>
  );
}

/** Two taps for something that can't be put back: the first asks, for 5 seconds. */
function useConfirm(act: () => Promise<void>) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 5000);
    return () => clearTimeout(t);
  }, [confirming]);
  const ask = async () => {
    if (!confirming) return setConfirming(true);
    setBusy(true);
    await act();
    setBusy(false);
    setConfirming(false);
  };
  return { confirming, busy, ask };
}

function useDelete(trip: Trip, onError: (m: string) => void, after = "/") {
  const { remove } = useTripStore();
  const router = useRouter();
  const { confirming, busy, ask } = useConfirm(async () => {
    if (await remove(trip.id)) router.replace(after);
    else onError("Couldn't delete the trip. Check your connection and try again.");
  });
  return { confirming, deleting: busy, del: ask };
}

function DeleteAction({ trip, confirming, deleting, del }: { trip: Trip } & ReturnType<typeof useDelete>) {
  return (
    <button type="button" className="lv-act" style={{ color: "var(--error-fg)" }} onClick={del} disabled={deleting} aria-live="polite">
      <span className="lv-act__ico" style={{ background: "var(--error-bg)", color: "var(--error-fg)" }}><Icon name="trash-2" /></span>
      <span>
        <b>{deleting ? "Deleting…" : confirming ? `Tap again to delete ${trip.name}` : "Delete trip"}</b>
        <small style={{ color: "var(--error-fg)" }}>Removes its price history too</small>
      </span>
      <span />
    </button>
  );
}

/** Sheet 10 · Manage trip. */
function ManageSheet({ trip, bookedHref, closeHref, onAction }: { trip: Trip; bookedHref: string; closeHref: string; onAction: (m: string) => void }) {
  const { setPaused } = useTripStore();
  const { confirming, deleting, del } = useDelete(trip, onAction);
  return (
    <Sheet title={`${trip.name} for ${goalsLabel(trip).toLowerCase()}`} closeHref={closeHref} labelId="manage-title">
      <p className="caption sdw-muted" style={{ margin: 0 }}>{lengthLabel(trip)} · {flightsLabel(trip)}</p>
      <div>
        <Link className="lv-act" href={`/trips/new?edit=${trip.id}`}>
          <span className="lv-act__ico"><Icon name="pencil" /></span>
          <span><b>Edit trip</b><small>Places, people, dates and flights</small></span>
          <Icon name="chevron-right" />
        </Link>
        <Link className="lv-act" href={bookedHref} scroll={false} replace>
          <span className="lv-act__ico" style={{ background: "var(--good-bg)", color: "var(--good-fg)" }}><Icon name="badge-check" /></span>
          <span><b>I booked this trip</b><small>Moves it to Booked and counts its leave</small></span>
          <Icon name="chevron-right" />
        </Link>
        <div className="lv-act" style={{ cursor: "default" }}>
          <span className="lv-act__ico"><Icon name="circle-pause" /></span>
          <label htmlFor="pause"><b>Pause watching</b><small>Stops the price checks</small></label>
          <Switch id="pause" checked={trip.status === "paused"} onChange={async (on) => { if (!(await setPaused(trip.id, on))) onAction(SAVE_FAILED); }} />
        </div>
        <DeleteAction trip={trip} confirming={confirming} deleting={deleting} del={del} />
      </div>
    </Sheet>
  );
}
