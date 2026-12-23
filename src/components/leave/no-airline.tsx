"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { airlineName, airlineOf, sgd, type AirlineIdea } from "@/lib/domain";
import type { Trip } from "@/lib/data/types";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { Button, LinkButton, Switch } from "@/components/ui";
import { AirlineLogo } from "./airlines";

/** None of the person's airlines reach a saved trip: the ones that do, to turn on for every trip (D-021). */
export function NoAirline({ trip, ideas, onError }: { trip: Trip; ideas: AirlineIdea[]; onError: (m: string) => void }) {
  const { settings, saveNow } = useSettings();
  const { checkPrices } = useTripStore();
  const router = useRouter();
  const [picked, setPicked] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const off = (i: AirlineIdea) => i.codes.filter((c) => !settings.allowlist.includes(c));
  const turnOn = [...new Set(picked.flatMap((n) => off(ideas[n])))];
  // Turned on in Settings since the last check.
  const ready = ideas.some((i) => off(i).length === 0);

  const go = async () => {
    setSaving(true);
    if (turnOn.length && !(await saveNow({ allowlist: [...settings.allowlist, ...turnOn] }))) {
      setSaving(false);
      return onError("Couldn't save that. Check your connection and try again.");
    }
    void checkPrices(trip.id, "manual", true);
    router.push(`/trips/${trip.id}/finding`);
  };

  return (
    <>
      <div className="lv-ideas">
        <div>
          <h2 className="display-m" style={{ margin: 0 }}>None of your airlines go there</h2>
          <p className="sdw-muted" style={{ margin: "6px 0 0", fontSize: 14, lineHeight: "20px" }}>Turn on any of these you&apos;d fly.</p>
        </div>
        <div className="lv-ideas__card">
          {ideas.map((idea, n) => {
            const id = `idea-${n}`, isOn = off(idea).length === 0;
            const alliance = idea.alliance ?? (idea.codes.length === 1 ? airlineOf(idea.codes[0])?.alliance ?? "No alliance" : undefined);
            return (
              <label key={idea.codes.join()} className="lv-ideas__row" htmlFor={id}>
                <span className="lv-ideas__logos">{idea.codes.map((c) => <AirlineLogo key={c} code={c} size={40} />)}</span>
                <span className="lv-ideas__text">
                  <b>{idea.codes.map(airlineName).join(" and ")}</b>
                  <small>{[alliance, `from ${sgd(idea.price)}`].filter(Boolean).join(" · ")}</small>
                  <small>{idea.stops === 0 ? "Direct" : `${idea.stops} stop${idea.stops > 1 ? "s" : ""}`}{idea.with.length > 0 && `, with ${idea.with.map(airlineName).join(" and ")}`}</small>
                </span>
                {isOn ? <span className="caption sdw-muted">On</span>
                  : <Switch id={id} checked={picked.includes(n)} onChange={(v) => setPicked((p) => (v ? [...p, n] : p.filter((x) => x !== n)))} />}
              </label>
            );
          })}
        </div>
        <p className="caption sdw-muted" style={{ margin: 0 }}>This applies to every trip. Change it in <Link href="/settings/airlines" style={{ textDecoration: "underline" }}>Settings</Link>.</p>
      </div>
      <div className="lv-actionbar lv-actionbar--stack" style={{ gap: 4 }}>
        <Button variant="primary" size="lg" block onClick={go} disabled={saving || (!turnOn.length && !ready)}>
          {saving ? "Saving…" : turnOn.length ? `Turn on ${turnOn.length} and find dates` : ready ? "Find dates" : "Turn on an airline to continue"}
        </Button>
        <LinkButton href="/" variant="ghost" block>Not now, keep the trip</LinkButton>
      </div>
    </>
  );
}
