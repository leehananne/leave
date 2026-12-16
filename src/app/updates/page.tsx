"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { getSampleTrip, getUpdates, ACTIVITY_ICON, tripHue } from "@/lib/data/repo";
import type { Update } from "@/lib/data/types";
import { useNow } from "@/lib/use-now";
import { useTripStore } from "@/lib/trips-store";
import { Button, Icon, NOT_CONNECTED, TopBar, useToast } from "@/components/ui";
import { DestinationStamp } from "@/components/leave/identity";
import { BookingSignal } from "@/components/leave/data";
import { MobileDock } from "@/components/shell/AppShell";

const DISC: Partial<Record<Update["kind"], { icon: string; bg: string; fg: string }>> = {
  confirmed: { icon: "badge-check", bg: "var(--good-bg)", fg: "var(--good-fg)" },
  stale: { icon: "clock", bg: "var(--stale-bg)", fg: "var(--stale-fg)" },
  holidays: { icon: "calendar-days", bg: "var(--accent-soft)", fg: "var(--accent-ink)" },
};

/** Screen 7 · Updates: price drops, confirmations, rank changes, failed refreshes, new holidays. */
export default function UpdatesPage() {
  const now = useNow();
  const toast = useToast();
  // Sample feed only in sample-data mode; real updates come from the fare job.
  const { sample } = useTripStore();
  const initial = useMemo(() => (sample ? getUpdates(now) : []), [sample]); // eslint-disable-line react-hooks/exhaustive-deps
  const [items, setItems] = useState(initial);
  const today = items.filter((u) => now.getTime() - new Date(u.at).getTime() < 24 * 3_600_000);
  const week = items.filter((u) => !today.includes(u));

  const card = (u: Update) => {
    const trip = u.tripId ? getSampleTrip(u.tripId, now) : undefined;
    const disc = DISC[u.kind];
    const lead = disc ? (
      <span className="lv-disc" style={{ background: disc.bg, color: disc.fg }} aria-hidden="true"><Icon name={disc.icon} size="lg" /></span>
    ) : trip ? (
      <DestinationStamp name={trip.name} motif={ACTIVITY_ICON[trip.activity]} hue={tripHue(trip)} size="sm" filled
        style={{ width: 44, height: 54, "--perf": "7px", "--hole": "2px" } as React.CSSProperties} motifSize={18} />
    ) : <span />;
    const body = (
      <div>
        <h3>{u.title}</h3>
        <p>
          {u.body}
          {u.highlight && <> <strong style={{ color: "var(--good-fg)" }}>{u.highlight}</strong>.</>}
        </p>
        {u.kind === "good-price" && <div style={{ marginTop: 8 }}><BookingSignal signal="good" /></div>}
        {u.kind === "stale" && <div style={{ marginTop: 8 }}><Button variant="secondary" size="sm" onClick={() => toast.show(NOT_CONNECTED)}>Retry now</Button></div>}
      </div>
    );
    const dot = u.unread ? <span className="lv-unread" aria-label="Unread" /> : <span />;
    return u.tripId && u.kind !== "stale" ? (
      <Link key={u.id} className="lv-note" href={`/trips/${u.tripId}`}>{lead}{body}{dot}</Link>
    ) : (
      <div key={u.id} className="lv-note">{lead}{body}{dot}</div>
    );
  };

  return (
    <div className="lv-page" style={{ gap: 12 }}>
      <TopBar
        back={{ href: "/", label: "Trips" }}
        right={<button type="button" className="sdw-topbar__link" onClick={() => setItems(items.map((u) => ({ ...u, unread: false })))}>Mark all read</button>}
      />
      <h1 className="display-l" style={{ margin: "0 0 4px" }}>Updates</h1>
      {items.length === 0 && (
        <p className="sdw-muted" style={{ margin: 0 }}>Nothing yet. Price drops, new leaders and failed checks for your trips show up here.</p>
      )}
      {today.length > 0 && <p className="overline sdw-muted" style={{ margin: "4px 0 0" }}>Today</p>}
      {today.map(card)}
      {week.length > 0 && <p className="overline sdw-muted" style={{ margin: "8px 0 0" }}>This week</p>}
      {week.map(card)}
      <MobileDock current="home" />
      {toast.node}
    </div>
  );
}
