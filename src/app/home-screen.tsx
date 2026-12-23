"use client";

import Link from "next/link";
import { isBooked, plannedTrips } from "@/lib/data/bookings";
import { holidaysAhead } from "@/lib/data/repo";
import { usePassport } from "@/lib/use-leave";
import { useUpdates } from "@/lib/updates-store";
import { useSettings } from "@/lib/settings-store";
import { useTrips } from "@/lib/use-trips";
import { leavePicture } from "@/lib/use-leave";
import { leaveHeadline, leaveNotes } from "@/components/leave/balance";
import { useOnline } from "@/lib/use-now";
import { holidaysFor, toISO } from "@/lib/domain";
import { Banner, Doodle, Icon, IconButton, LinkButton, TitleTabs } from "@/components/ui";
import { TripCardCompact, TripCardExpanded } from "@/components/leave/trips";
import { MobileDock } from "@/components/shell/AppShell";

/** Screen 1 · Home — saved trips. Also the empty and offline states (screen 12). */
export function HomeScreen({ empty }: { empty?: boolean }) {
  const { trips, now } = useTrips();
  const { settings } = useSettings();
  const online = useOnline();
  const { unread } = useUpdates();
  const past = usePassport();
  const today = toISO(now);
  const watching = empty ? [] : plannedTrips(trips);
  const booked = trips.filter((t) => isBooked(t.trip, today));
  const none = empty || trips.length === 0;
  const ly = leavePicture(empty ? [] : trips, settings, today);

  // Hero: a trip with a Good price (fresh data only), else the first one.
  const hero = watching.find((t) => t.best?.signal === "good" && !t.stale && t.trip.status !== "paused") ?? watching[0];
  const rest = watching.filter((t) => t !== hero);

  return (
    <div className="lv-page">
      <header className="lv-only-mobile" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span className="lv-brand">Leave</span>
        <span style={{ display: "flex", gap: 4 }}>
          <IconButton icon="bell" label={unread ? `Updates, ${unread} new` : "Updates"} mark={unread > 0} variant="ghost" href="/updates" />
          <IconButton icon="settings" label="Settings" variant="ghost" href="/settings" />
        </span>
      </header>

      {!online && (
        <Banner kind="info" icon="info" title="You're offline">
          Showing the last prices you loaded. Changes sync when you're back.
        </Banner>
      )}

      {none ? (
        <EmptyHome online={online} />
      ) : (
        <>
          <section aria-label={`Your leave in ${ly.year}`} className="lv-leavecard lv-only-mobile">
            <Doodle name="plane" size={56} style={{ backgroundColor: "var(--sticker-sky-ink)" }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
              <span className="lv-leavecard__over">{ly.year} leave</span>
              <span className="lv-leavecard__big">{leaveHeadline(ly.balance)}</span>
              {leaveNotes(ly, today, holidaysAhead(ly.year, now, holidaysFor(settings.userHolidays)), settings.leave.reserve).map((n) => (
                <span key={n} style={{ font: "400 12px/16px var(--font-sans)" }}>{n}</span>
              ))}
            </div>
          </section>

          {hero && <h1 className="sdw-sr">Your trips</h1>}
          <div style={{ marginTop: 4 }}>
            <TitleTabs
              label="Trips"
              tabs={[
                { label: "Watching", count: watching.length, href: "/", selected: true },
                { label: "Booked", count: booked.length, href: "/trips?tab=booked", selected: false },
                { label: "Past", count: past.length, href: "/trips?tab=past", selected: false },
              ]}
            />
          </div>

          {!hero && <EmptyHome online={online} />}
          {hero && <TripCardExpanded trip={hero.trip} best={hero.best} stale={hero.stale} change={hero.change} />}
          {rest.map((t) => <TripCardCompact key={t.trip.id} trip={t.trip} best={t.best} stale={t.stale} />)}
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
    { label: "Best long weekends in 2027", icon: "calendar-days", hue: "mustard", q: "len=4" },
  ];
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10, padding: "24px 0 8px" }}>
        <Doodle name="traveller" width={150} height={160} />
        <h1 className="display-l" style={{ margin: "8px 0 0" }}>Where to next?</h1>
        <p className="sdw-muted" style={{ margin: 0, maxWidth: 300 }}>Add a trip and I&apos;ll watch fares, count your leave and find the three best windows.</p>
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
