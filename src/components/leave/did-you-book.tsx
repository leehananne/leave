"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dayWord, fmtRange, num, type RankedWindow } from "@/lib/domain";
import { Button } from "@/components/ui";

const KEY = "lv-left-to-book";
const ASK_WITHIN_MS = 86_400_000;

/** Remembers which dates someone left to look at on Google Flights. */
export function leftToBook(tripId: string, w: Pick<RankedWindow, "depart" | "ret">) {
  try { localStorage.setItem(KEY, JSON.stringify({ tripId, depart: w.depart, ret: w.ret, at: Date.now() })); } catch { /* private window */ }
}
const forget = () => {
  try { localStorage.removeItem(KEY); } catch { /* private window */ }
};
function pending(tripId: string, windows: RankedWindow[]): RankedWindow | undefined {
  try {
    const left = JSON.parse(localStorage.getItem(KEY) ?? "null") as { tripId: string; depart: string; ret: string; at: number } | null;
    if (left?.tripId !== tripId || Date.now() - left.at > ASK_WITHIN_MS) return undefined;
    return windows.find((w) => w.depart === left.depart && w.ret === left.ret);
  } catch {
    return undefined;
  }
}

/** Asked once on the way back from Google Flights, because the app can't see a booking made there (D-035). */
export function DidYouBook({ tripId, windows, hidden }: { tripId: string; windows: RankedWindow[]; hidden: boolean }) {
  const router = useRouter();
  const [w, setW] = useState<RankedWindow>();
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && setW(pending(tripId, windows));
    look();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [tripId, windows]);

  if (!w || hidden) return null;
  const done = () => {
    forget();
    setW(undefined);
  };
  const L = w.leave.leaveDays;
  return (
    <section className="lv-askbook" aria-labelledby="askbook-title" role="status">
      <div>
        <h2 className="title" id="askbook-title" style={{ margin: 0 }}>Did you book these dates?</h2>
        <p className="caption sdw-muted" style={{ margin: "4px 0 0" }}>
          {fmtRange(w.depart, w.ret)}. Moves the trip to Booked{L > 0 && ` and counts ${num(L)} leave ${dayWord(L)}`}.
        </p>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="secondary" style={{ flex: 1 }} onClick={done}>Not yet</Button>
        <Button variant="primary" style={{ flex: 1.4 }} onClick={() => { done(); router.push(`/trips/${tripId}?${w.rank > 1 ? `w=${w.rank}&` : ""}sheet=booked`, { scroll: false }); }}>Yes, I booked</Button>
      </div>
    </section>
  );
}
