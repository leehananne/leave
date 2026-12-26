"use client";

import { useState } from "react";
import { airlineName, airlineOf, type RankedWindow } from "@/lib/domain";
import { Button, Icon, Sheet } from "@/components/ui";

/** The low-cost airlines on a window's flights, by name. Older prices have no flights saved, only the airline. */
export function bagAirlines(w: Pick<RankedWindow, "bagsExtra" | "segments" | "carrier">): string[] {
  if (!w.bagsExtra) return [];
  const flown = (w.segments ?? []).map((s) => s.operating).filter((code) => airlineOf(code)?.bagsExtra);
  return [...new Set(flown.length ? flown : [w.carrier])].map(airlineName);
}

/** "Bags extra", and what that means for this price. No amount: the fare data doesn't give one (D-034). */
export function BagsPill({ airlines }: { airlines: string[] }) {
  const [open, setOpen] = useState(false);
  const names = airlines.join(" and ");
  return (
    <>
      <button type="button" className="sdw-chip sdw-chip--info lv-bags" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="luggage" />Bags extra<Icon name="chevron-right" className="lv-bags__more" />
      </button>
      {open && (
        <Sheet big title="Bags cost extra" labelId="lv-bags-title" onClose={() => setOpen(false)}
          footer={<Button variant="primary" size="lg" block onClick={() => setOpen(false)}>Got it</Button>}>
          <div className="lv-bags__note">
            <p>{names} fares usually don&apos;t include a checked bag. The fee isn&apos;t in the fare data, so it isn&apos;t in this price or the ranking.</p>
            <h3>Only a cabin bag?</h3>
            <p>There&apos;s usually nothing to add. Check the size and weight limits.</p>
            <h3>Checking a bag?</h3>
            <p>See the fee on {names} before you book, then compare the total with your other dates.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}
