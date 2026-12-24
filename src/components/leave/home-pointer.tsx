"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui";
import { markHomePointerSeen, seenHomePointer } from "@/lib/first-trip";

/** After the page has settled, so the light lands on a button that has stopped moving. */
const WAIT_MS = 700;

const pillBox = () => {
  const r = document.querySelector(".lv-home")?.getBoundingClientRect();
  return r?.width ? r : undefined;
};

/**
 * Dims the page around the pill that goes back to your trips, once per browser, when someone first sees a trip's
 * results (D-030). It measures the real pill, so it follows the layout. The pill still works; Escape closes this.
 */
export function HomePointer({ ready }: { ready: boolean }) {
  const [box, setBox] = useState<DOMRect>();
  const ref = useRef<HTMLDialogElement>(null);
  const open = !!box;

  useEffect(() => {
    if (!ready || seenHomePointer()) return;
    const t = setTimeout(() => setBox(pillBox()), WAIT_MS);
    return () => clearTimeout(t);
  }, [ready]);

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector("button")?.focus(); // not the pill, which comes first
    }
    const measure = () => setBox(pillBox());
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [open]);

  const done = useCallback(() => {
    markHomePointerSeen();
    ref.current?.close();
    setBox(undefined);
  }, []);

  if (!box) return null;
  return (
    <dialog ref={ref} className="lv-dialog lv-point" aria-labelledby="point-title" aria-describedby="point-text"
      onCancel={(e) => { e.preventDefault(); done(); }}
      style={{ "--x": `${box.left}px`, "--y": `${box.top}px`, "--w": `${box.width}px`, "--h": `${box.height}px` } as CSSProperties}>
      <Link href="/" className="lv-point__light" aria-label="Go to your trips" onClick={markHomePointerSeen} />
      <svg className="lv-point__arrow" width="64" height="72" viewBox="0 0 64 72" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M58 66C34 64 16 44 14 8" />
        <path d="M4 19 14 6l11 12" />
      </svg>
      <div className="lv-point__note">
        <h2 className="display-m" id="point-title" style={{ margin: 0 }}>Your trips are here</h2>
        <p id="point-text">You can leave this page. Tap Trips to see every trip, or to add another.</p>
        <Button variant="primary" block onClick={done}>Got it</Button>
      </div>
    </dialog>
  );
}
