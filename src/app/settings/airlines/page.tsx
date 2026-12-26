"use client";

import { useEffect, useRef, useState } from "react";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { Button } from "@/components/ui";
import { AirlinePicker } from "@/components/leave/airlines";
import { SubPage } from "@/components/leave/settings";

/**
 * Settings · the airlines flights are looked up on. Changes save as they're made. Saved trips aren't searched again on
 * their own, because every check spends searches (D-017), so once the list has changed the page offers to check the
 * watched trips with it now instead of at their next weekly check (D-033).
 */
export default function AirlinesPage() {
  const { settings, status } = useSettings();
  const { trips, sample, checkPrices } = useTripStore();
  // Paused trips stay paused; booked and past ones aren't checked at all.
  const watched = trips.filter((t) => t.status === "watching");

  // The list as it was when this person's settings had loaded, to tell whether it has changed since.
  const before = useRef<string | null>(null);
  const now = [...settings.allowlist].sort().join();
  useEffect(() => {
    if (status === "ready" && before.current === null) before.current = now;
  }, [status, now]);
  const changed = before.current !== null && before.current !== now;

  const [state, setState] = useState<"idle" | "starting" | "started" | "failed">("idle");
  useEffect(() => setState("idle"), [now]);

  const checkAll = async () => {
    setState("starting");
    const kicks = await Promise.all(watched.map((t) => checkPrices(t.id, "manual", true)));
    setState(kicks.some((k) => k.state === "started") ? "started" : "failed");
  };

  const offer = changed && !sample && watched.length > 0 && settings.allowlist.length > 0;
  const n = watched.length, label = `${n} trip${n > 1 ? "s" : ""}`;
  return (
    <SubPage title="Airlines you&apos;ll fly" right={<span className="caption sdw-muted">{settings.allowlist.length} on</span>} bodyClass="lv-airlines-body"
      footer={offer && (
        <div className="lv-recheck">
          <Button variant="primary" size="lg" block onClick={checkAll} disabled={state === "starting" || state === "started"}>
            {state === "starting" ? "Starting…" : state === "started" ? `Checking ${label}` : `Check ${label} with these airlines`}
          </Button>
          <p className="caption sdw-muted" role="status">
            {state === "started" ? "New prices show on each trip in about a minute."
              : state === "failed" ? "Couldn't start the checks. Try again, or use Check prices on a trip."
              : "About 5 to 8 searches a trip. Otherwise they wait for their weekly check."}
          </p>
        </div>
      )}>
      <AirlinePicker />
    </SubPage>
  );
}
