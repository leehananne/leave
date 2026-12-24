"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, ago, toISO } from "@/lib/domain";
import { ACTIVITY_ICON, tripHue } from "@/lib/data/repo";
import type { Trip, Update } from "@/lib/data/types";
import { isUnread } from "@/lib/updates";
import { useUpdates } from "@/lib/updates-store";
import { useNow } from "@/lib/use-now";
import { useTripStore } from "@/lib/trips-store";
import { Banner, Button, Doodle, Icon, TopBar } from "@/components/ui";
import { DestinationStamp } from "@/components/leave/identity";
import { BookingSignal } from "@/components/leave/data";
import { MobileDock } from "@/components/shell/AppShell";

/** Screen 7 · Updates: what the fare checks found. Opening it marks everything as seen. */
export default function UpdatesPage() {
  const now = useNow();
  const { trips, status: tripsStatus, retry: retryTrips } = useTripStore();
  const { updates, status, seenAt, markSeen, retry } = useUpdates();
  // When the person looked last, before this visit: the dots stay until they leave.
  const [since, setSince] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (status !== "ready" || since !== undefined) return;
    setSince(seenAt);
    markSeen();
  }, [status, since, seenAt, markSeen]);

  const failed = status === "error" || tripsStatus === "error";
  const day = toISO(now);
  const groupOf = (u: Update) => {
    const d = toISO(new Date(u.at));
    return d === day ? "Today" : d > addDays(day, -7) ? "This week" : "Earlier";
  };

  return (
    <div className="lv-page" style={{ gap: 12 }}>
      <TopBar back={{ href: "/", label: "Trips", home: true }} />
      <h1 className="display-l" style={{ margin: "0 0 4px" }}>Updates</h1>
      {failed ? (
        <Banner kind="error" icon="cloud-off" title="Couldn't load your updates"
          action={<Button variant="secondary" size="sm" onClick={tripsStatus === "error" ? retryTrips : retry}>Try again</Button>}>
          Check your connection.
        </Banner>
      ) : status === "loading" ? (
        <p className="caption sdw-muted" aria-busy="true" style={{ margin: 0 }}>Loading…</p>
      ) : updates.length === 0 ? (
        <div className="sdw-empty">
          <Doodle name="plane" size={120} />
          <h2 className="sdw-empty__title">Nothing new</h2>
          <p className="sdw-empty__body">{trips.length ? "When a price drops or a new window takes No.1, it shows up here." : "Add a trip and its price changes show up here."}</p>
        </div>
      ) : (
        ["Today", "This week", "Earlier"].map((name) => {
          const group = updates.filter((u) => groupOf(u) === name);
          return group.length > 0 && (
            <section key={name} style={{ display: "contents" }} aria-label={name}>
              <h2 className="overline sdw-muted" style={{ margin: "4px 0 0" }}>{name}</h2>
              {group.map((u) => (
                <Note key={u.id} update={u} trip={trips.find((t) => t.id === u.tripId)} when={ago(u.at, now)} unread={since !== undefined && isUnread(u, since)} />
              ))}
            </section>
          );
        })
      )}
      <MobileDock current="home" />
    </div>
  );
}

function Note({ update: u, trip, when, unread }: { update: Update; trip?: Trip; when: string; unread: boolean }) {
  const { checkPrices } = useTripStore();
  const router = useRouter();
  const failed = u.kind === "failed";
  const content = (
    <>
      {failed ? (
        <span className="lv-disc" style={{ background: "var(--stale-bg)", color: "var(--stale-fg)" }} aria-hidden="true"><Icon name="clock" size="lg" /></span>
      ) : trip ? (
        <DestinationStamp name={trip.name} motif={ACTIVITY_ICON[trip.activity]} hue={tripHue(trip)} size="sm" filled
          style={{ width: 44, height: 54, "--perf": "7px", "--hole": "2px" } as React.CSSProperties} motifSize={18} />
      ) : <span />}
      <div>
        <h3>{u.title}</h3>
        <p>{u.body}</p>
        <div className="sdw-row" style={{ gap: 8, marginTop: 8 }}>
          {u.good && <BookingSignal signal="good" />}
          {failed && (
            <Button variant="secondary" size="sm" onClick={() => {
              void checkPrices(u.tripId);
              router.push(`/trips/${u.tripId}/finding`);
            }}>Check again</Button>
          )}
          <span className="caption sdw-muted">{when}</span>
        </div>
      </div>
      {unread ? <span className="lv-unread" role="img" aria-label="New" /> : <span />}
    </>
  );
  return failed ? <div className="lv-note">{content}</div> : <Link className="lv-note" href={`/trips/${u.tripId}`}>{content}</Link>;
}
