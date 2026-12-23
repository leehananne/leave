"use client";

import { useState } from "react";
import { AGE_GROUP, personName, preferencesFor, wants, type Person, type Picture, type Preference } from "@/lib/domain";
import { usePeople } from "@/lib/people-store";
import { Avatar, PersonSheet, PictureSheet } from "@/components/leave/people";
import { Button, Icon, TopBar } from "@/components/ui";

const SHORT: Record<Preference, string> = {
  onLap: "sits on a lap", schoolHolidays: "school holidays only", mildMonths: "milder months", easyJourneys: "easier journeys",
};

/** "Senior · milder months, easier journeys". The group is left out when it's already what they're called. */
function about(p: Person): string {
  const likes = preferencesFor(p.ageGroup).filter((k) => wants(p, k)).map((k) => SHORT[k]).join(", ");
  return [p.name ? AGE_GROUP[p.ageGroup].label : AGE_GROUP[p.ageGroup].ages, likes].filter(Boolean).join(" · ");
}

/** Settings → the people someone travels with (D-020). */
export default function PeoplePage() {
  const { me, others, status, retry, saveMyPicture } = usePeople();
  const [open, setOpen] = useState<"me" | "new" | Person>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const close = () => { setOpen(undefined); setError(undefined); };

  const saveMine = async (picture: Picture) => {
    setBusy(true);
    const ok = await saveMyPicture(picture);
    setBusy(false);
    if (ok) close();
    else setError("Couldn't save. Check your connection and try again.");
  };

  return (
    <div className="lv-page" style={{ gap: 16, paddingBottom: 40 }}>
      <TopBar back={{ href: "/settings", label: "Settings" }} />
      <div>
        <h1 className="display-l" style={{ margin: 0 }}>People you travel with</h1>
        <p className="sdw-muted" style={{ margin: "8px 0 0" }}>Tap them onto a trip, or mention them in the chat.</p>
      </div>

      {status === "error" ? (
        <section className="sdw-card" style={{ padding: 18, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <span>Couldn&apos;t load your list.</span>
          <Button variant="secondary" size="sm" icon="refresh-cw" onClick={retry}>Try again</Button>
        </section>
      ) : (
        <section className="sdw-card" style={{ padding: "4px 18px" }} aria-label="People" aria-busy={status === "loading"}>
          <button type="button" className="lv-folk" onClick={() => setOpen("me")} disabled={status === "loading"}>
            <Avatar person={me} size="row" />
            <span><b>You</b><small>Your leave is the only leave counted</small></span>
            <Icon name="chevron-right" />
          </button>
          {others.map((p) => (
            <button key={p.id} type="button" className="lv-folk" onClick={() => setOpen(p)}>
              <Avatar person={p} size="row" />
              <span><b>{personName(p)}</b><small>{about(p)}</small></span>
              <Icon name="chevron-right" />
            </button>
          ))}
        </section>
      )}

      <Button variant="secondary" block icon="plus" onClick={() => setOpen("new")} disabled={status !== "ready"}>Add someone</Button>
      <p className="caption sdw-muted" style={{ margin: 0 }}>
        Only you can see this list. It holds what you call them, an age group, what suits them and the picture you make. When you use the chat, Claude sees their names and age groups.
      </p>

      {open === "me" ? <PictureSheet person={me} onClose={close} onUse={saveMine} busy={busy} error={error} />
        : open && <PersonSheet person={open === "new" ? undefined : open} onClose={close} />}
    </div>
  );
}
