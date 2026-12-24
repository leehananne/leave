"use client";

import type { ReactNode } from "react";
import type { Trip } from "@/lib/data/types";
import { useTrip, useTripStore } from "@/lib/trips-store";
import { Banner, Button, Doodle, LinkButton } from "@/components/ui";

/**
 * Renders a trip page once the trip is loaded: "Loading…" while the trips load, a retry if that failed, and
 * "Not here" for an id that isn't one of yours (or was deleted).
 */
export function TripGate({ id, children }: { id: string; children: (trip: Trip) => ReactNode }) {
  const { status, retry } = useTripStore();
  const trip = useTrip(id);
  if (trip) return <>{children(trip)}</>;
  if (status === "error") {
    return (
      <div className="lv-page lv-gate">
        <Banner kind="error" icon="cloud-off" title="Couldn't load your trips"
          action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
          Check your connection.
        </Banner>
      </div>
    );
  }
  if (trip === null) return <TripNotFound />;
  return <div className="lv-page lv-gate" aria-busy="true"><p className="caption sdw-muted">Loading…</p></div>;
}

export function TripNotFound() {
  return (
    <div className="lv-page">
      <div className="sdw-empty">
        <Doodle name="confused-emoji" size={120} />
        <h1 className="sdw-empty__title">Not here</h1>
        <p className="sdw-empty__body">This page doesn&apos;t exist, or the trip was deleted.</p>
        <LinkButton href="/" variant="primary">Back to trips</LinkButton>
      </div>
    </div>
  );
}
