"use client";

import Link from "next/link";
import { plannedTrips } from "@/lib/data/bookings";
import { useOnline } from "@/lib/use-now";
import { useTripStore } from "@/lib/trips-store";
import { useTrips } from "@/lib/use-trips";
import { cheaperNow } from "@/lib/updates";
import { useUpdates } from "@/lib/updates-store";
import { Banner, Doodle, Icon, LinkButton } from "@/components/ui";
import { HomeHeader, HomeTop, Nothing, TripsLoaded } from "@/components/leave/home-top";
import { TripCardCompact, TripCardExpanded } from "@/components/leave/trips";
import { MobileDock } from "@/components/shell/AppShell";

/** Screen 1 · Home — saved trips. Also the empty and offline states (screen 12). */
export function HomeScreen({ empty }: { empty?: boolean }) {
  const { trips } = useTrips();
  const { status } = useTripStore();
  const { updates } = useUpdates();
  const online = useOnline();
  const watching = empty ? [] : plannedTrips(trips);
  const none = empty || (status === "ready" && trips.length === 0);

  // Hero: a trip with a Good price (fresh data only), else the first one.
  const hero = watching.find((t) => t.best?.signal === "good" && !t.stale && t.trip.status !== "paused") ?? watching[0];
  const rest = watching.filter((t) => t !== hero);

  return (
    <div className="lv-page">
      <HomeHeader />

      {!online && (
        <Banner kind="info" icon="info" title="You're offline">
          Showing the last prices you loaded.
        </Banner>
      )}

      {none ? (
        <EmptyHome online={online} />
      ) : (
        <>
          <HomeTop tab="watching" />
          <TripsLoaded>
            {hero ? (
              <>
                <h1 className="sdw-sr">Your trips</h1>
                <TripCardExpanded trip={hero.trip} best={hero.best} stale={hero.stale} cheaper={cheaperNow(hero.trip, updates)} />
              </>
            ) : (
              <Nothing doodle="traveller" title="Where to next?" action={<LinkButton href="/trips/new" variant="accent" icon="plus">Add a trip</LinkButton>}>
                No trips being watched.
              </Nothing>
            )}
            {rest.map((t) => <TripCardCompact key={t.trip.id} trip={t.trip} best={t.best} stale={t.stale} />)}
          </TripsLoaded>
        </>
      )}

      <MobileDock current="home" calendarHref={hero ? `/trips/${hero.trip.id}/calendar` : "/trips/new"} />
    </div>
  );
}

function EmptyHome({ online }: { online: boolean }) {
  const ideas = [
    { label: "Japan in autumn", icon: "leaf", hue: "olive", q: "goal=foliage&dest=Japan" },
    { label: "A week of skiing", icon: "mountain-snow", hue: "sky", q: "goal=skiing" },
    { label: "Long weekends", icon: "calendar-days", hue: "mustard", q: "len=4" },
  ];
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10, padding: "24px 0 8px" }}>
        <Doodle name="traveller" width={150} height={160} />
        <h1 className="display-l" style={{ margin: "8px 0 0" }}>Where to next?</h1>
        <p className="sdw-muted" style={{ margin: 0 }}>Add a trip to see its three best dates.</p>
      </div>
      {online ? (
        <LinkButton href="/trips/new" variant="accent" size="lg" block icon="plus">Add a trip</LinkButton>
      ) : (
        <>
          <button type="button" className="sdw-btn sdw-btn--accent sdw-btn--lg sdw-btn--block" disabled aria-disabled="true">Add a trip</button>
          <p className="caption sdw-muted" style={{ margin: "-6px 0 0" }}>Adding a trip needs a connection to search fares.</p>
        </>
      )}
      <p className="overline sdw-muted" style={{ margin: "6px 0 0" }}>Or start from an idea</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {ideas.map((i) => (
          <Link key={i.label} className="lv-idea" href={`/trips/new?${i.q}`}
            style={{ background: `var(--sticker-${i.hue}-fill)`, color: `var(--sticker-${i.hue}-ink)` }}>
            <Icon name={i.icon} />
            {i.label}
          </Link>
        ))}
      </div>
    </>
  );
}
