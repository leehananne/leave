"use client";

import type { ReactNode } from "react";
import { isBooked, isWatched } from "@/lib/data/bookings";
import { holidaysAhead } from "@/lib/data/repo";
import { holidaysFor, toISO } from "@/lib/domain";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { useUpdates } from "@/lib/updates-store";
import { leavePicture, usePassport } from "@/lib/use-leave";
import { useTrips } from "@/lib/use-trips";
import { Banner, Button, Doodle, IconButton, TitleTabs } from "@/components/ui";
import { leaveHeadline, leaveNotes } from "./balance";

/** The phone's top row: brand, updates and settings. The sidebar has them from 640px. */
export function HomeHeader() {
  const { unread } = useUpdates();
  return (
    <header className="lv-only-mobile" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <span className="lv-brand">Leave</span>
      <span style={{ display: "flex", gap: 4 }}>
        <IconButton icon="bell" label={unread ? `Updates, ${unread} new` : "Updates"} mark={unread > 0} variant="ghost" href="/updates" />
        <IconButton icon="settings" label="Settings" variant="ghost" href="/settings" />
      </span>
    </header>
  );
}

/**
 * The leave card and the Watching, Booked and Past tabs. All three lists start with it, so the tabs stay where they
 * are when you switch. While trips load, the card keeps its place without figures that would change.
 */
export function HomeTop({ tab }: { tab: "watching" | "booked" | "past" }) {
  const { trips, now } = useTrips();
  const { settings } = useSettings();
  const { status } = useTripStore();
  const past = usePassport();
  const today = toISO(now);
  const ready = status === "ready";
  const ly = leavePicture(trips, settings, today);
  const notes = leaveNotes(ly, today, holidaysAhead(ly.year, now, holidaysFor(settings.userHolidays)), settings.leave.reserve);
  const count = (n: number) => (ready ? n : undefined);
  return (
    <>
      <section aria-label={`Your leave in ${ly.year}`} className="lv-leavecard lv-only-mobile">
        <Doodle name="plane" size={56} style={{ backgroundColor: "var(--sticker-sky-ink)" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
          <span className="lv-leavecard__over">{ly.year} leave</span>
          <span className="lv-leavecard__big">{ready ? leaveHeadline(ly.balance) : "\u00a0"}</span>
          {(ready ? notes : ["\u00a0"]).map((n) => <span key={n} style={{ font: "400 12px/16px var(--font-sans)" }}>{n}</span>)}
        </div>
      </section>
      <div style={{ marginTop: 4 }}>
        <TitleTabs
          label="Trips"
          tabs={[
            { label: "Watching", count: count(trips.filter((t) => isWatched(t.trip)).length), href: "/", selected: tab === "watching" },
            { label: "Booked", count: count(trips.filter((t) => isBooked(t.trip, today)).length), href: "/trips?tab=booked", selected: tab === "booked" },
            { label: "Past", count: count(past.length), href: "/trips?tab=past", selected: tab === "past" },
          ]}
        />
      </div>
    </>
  );
}

/** The list once trips are in: "Loading…" until then, and a retry if that failed. */
export function TripsLoaded({ children }: { children: ReactNode }) {
  const { status, retry } = useTripStore();
  if (status === "error") {
    return (
      <Banner kind="error" icon="cloud-off" title="Couldn't load your trips"
        action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
        Check your connection.
      </Banner>
    );
  }
  if (status === "loading") return <p className="caption sdw-muted" aria-busy="true" style={{ margin: 0 }}>Loading…</p>;
  return <>{children}</>;
}

/** A list with nothing in it. */
export function Nothing({ doodle, title, action, children }: { doodle: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="sdw-empty" style={{ paddingBlock: 32 }}>
      <Doodle name={doodle} size={120} />
      <h1 className="sdw-empty__title">{title}</h1>
      <p className="sdw-empty__body">{children}</p>
      {action}
    </div>
  );
}
