"use client";

import Link from "next/link";
import { amount, num, oneDp, toISO } from "@/lib/domain";
import { isBooked, isWatched } from "@/lib/data/bookings";
import { ACTIVITY_ICON } from "@/lib/data/repo";
import type { PastTrip } from "@/lib/data/types";
import { useTrips } from "@/lib/use-trips";
import { usePassport } from "@/lib/use-leave";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { Banner, Button, Doodle, LinkButton, TitleTabs, TopBar } from "@/components/ui";
import { DestinationStamp } from "@/components/leave/identity";
import { Key } from "@/components/leave/data";
import { Ticket } from "@/components/leave/ticket";
import { MobileDock } from "@/components/shell/AppShell";

const TILT = ["-4deg", "3deg", "-2deg", "5deg", "-5deg"];

/** Screen 11 · Booked and past trips. */
export function TripsScreen({ tab }: { tab: "booked" | "past" }) {
  const { trips, now } = useTrips();
  const { status, retry } = useTripStore();
  const { settings } = useSettings();
  const today = toISO(now);
  const watching = trips.filter((t) => isWatched(t.trip)).length;
  const booked = trips.map((t) => t.trip).filter((t) => isBooked(t, today))
    .sort((a, b) => a.booking!.depart.localeCompare(b.booking!.depart));
  const past = usePassport();
  const years = [...new Set(past.map((p) => p.year))].sort((a, b) => b - a);

  return (
    <div className="lv-page" style={{ gap: 14, paddingBottom: 120 }}>
      <div className="lv-only-mobile"><TopBar back={{ href: "/", label: "Leave" }} /></div>
      <TitleTabs
        label="Trips"
        tabs={[
          { label: "Watching", count: watching, href: "/", selected: false },
          { label: "Booked", count: booked.length, href: "/trips?tab=booked", selected: tab === "booked" },
          { label: "Past", count: past.length, href: "/trips?tab=past", selected: tab === "past" },
        ]}
      />

      {status === "error" ? (
        <Banner kind="error" icon="cloud-off" title="Couldn't load your trips"
          action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
          Check your connection.
        </Banner>
      ) : status === "loading" ? (
        <p className="caption sdw-muted" aria-busy="true" style={{ margin: 0 }}>Loading…</p>
      ) : tab === "booked" ? (
        booked.length ? (
          <>
            {booked.map((trip) => <Ticket key={trip.id} trip={trip} settings={settings} today={today} href={`/trips/${trip.id}`} />)}
            <p className="caption sdw-muted" style={{ margin: 0, textAlign: "center" }}>Leave for these trips comes off your balance.</p>
          </>
        ) : (
          <Nothing doodle="boarding-pass" title="Nothing booked yet" action={watching ? <LinkButton href="/" variant="secondary">See your trips</LinkButton> : <LinkButton href="/trips/new" variant="secondary">Add a trip</LinkButton>}>
            Once you&apos;ve booked, open the trip, tap Edit, then &ldquo;I booked a window&rdquo;.
          </Nothing>
        )
      ) : past.length ? (
        years.map((y) => <Passport key={y} year={y} trips={past.filter((p) => p.year === y)} />)
      ) : (
        <Nothing doodle="globe" title="No past trips yet">Booked trips move here the day after you&apos;re back.</Nothing>
      )}
      <MobileDock current="home" />
    </div>
  );
}

function Nothing({ doodle, title, action, children }: { doodle: string; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="sdw-empty">
      <Doodle name={doodle} size={120} />
      <h1 className="sdw-empty__title">{title}</h1>
      <p className="sdw-empty__body">{children}</p>
      {action}
    </div>
  );
}

function Passport({ year, trips }: { year: number; trips: PastTrip[] }) {
  const paid = trips.filter((p) => p.spent != null);
  const spent = paid.reduce((n, p) => n + p.spent!, 0);
  const off = trips.reduce((n, p) => n + p.daysOff, 0);
  const leave = trips.reduce((n, p) => n + p.leave, 0);
  return (
    <section style={{ background: "var(--surface)", borderRadius: 24, padding: 18, display: "flex", flexDirection: "column", gap: 14 }} aria-label={`${year} passport`}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h2 className="display-m" style={{ margin: 0 }}>{year} passport</h2>
        <span className="caption sdw-muted">{trips.length} {trips.length === 1 ? "trip" : "trips"}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, justifyItems: "center" }}>
        {trips.map((p, i) => {
          const stamp = (
            <>
              <DestinationStamp name={p.name} motif={ACTIVITY_ICON[p.activity]} hue={p.hue} size="sm" filled decorative={false} style={{ transform: `rotate(${TILT[i % TILT.length]})` }} />
              <span className="caption sdw-muted">{p.month}</span>
            </>
          );
          const look = { display: "flex", flexDirection: "column", alignItems: "center", gap: 4, color: "inherit", textDecoration: "none" } as const;
          return p.id ? <Link key={p.id} href={`/trips/${p.id}`} style={look}>{stamp}</Link> : <div key={p.name + p.month} style={look}>{stamp}</div>;
        })}
      </div>
      <div className="sdw-keys">
        <Key label="Spent" pre={paid.length ? "S$" : undefined} value={paid.length ? amount(spent) : "–"} size={20}
          sub={paid.length > 0 && paid.length < trips.length ? `on ${paid.length} of ${trips.length}` : undefined} />
        <Key label="Days off" value={off} size={20} />
        <Key label="Leave" value={num(leave)} size={20} sub={leave > 0 ? `${oneDp(off / leave)}×` : undefined} />
      </div>
    </section>
  );
}
