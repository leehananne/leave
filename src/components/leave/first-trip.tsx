"use client";

import { useState, type ReactNode } from "react";
import type { Trip } from "@/lib/data/types";
import { ACTIVITY_ICON, tripHue } from "@/lib/data/repo";
import { Button, Doodle, Icon, LinkButton } from "@/components/ui";
import { markFirstTripSeen } from "@/lib/first-trip";
import { DestinationStamp } from "./identity";
import { rangeLabel } from "./trips";

/**
 * What happens after a first trip, told while its fares are being found: the wait is about a minute. The search shows
 * along the top, and the last card's button goes to wherever it has got to.
 */
export function FirstTripGuide({ trip, search, onDone }: {
  trip: Trip;
  search: "running" | "ready" | "stopped";
  onDone: () => void;
}) {
  const [at, setAt] = useState(0);
  const cards: { title: string; body: ReactNode; hue: string; art: ReactNode }[] = [
    {
      title: "Only the best three",
      body: "Leave ranks your dates on fare, leave and season. No.1 wins, but you’re the boss.",
      hue: "mustard",
      art: <Doodle name="trophy" className="lv-guide__doodle" style={{ backgroundColor: "currentColor" }} />,
    },
    {
      title: "Your trips live here",
      body: (
        <>
          <span className="lv-only-mobile">Lost? Tap <Icon name="house" className="lv-guide__house" /><span className="sdw-sr">the house</span> and you’re back at your trips.</span>
          <span className="lv-from-md">Every trip you add stays in the list on the left.</span>
        </>
      ),
      hue: "sky",
      art: <HomePicture trip={trip} />,
    },
    {
      title: "Now go live your life",
      body: (
        <>
          Fares get checked again about once a week.{" "}
          <span className="lv-only-mobile">A dot on the bell means news.</span>
          <span className="lv-from-md">News lands in Updates.</span>
        </>
      ),
      hue: "tomato",
      art: <Doodle name="sun-umbrella" className="lv-guide__doodle" style={{ backgroundColor: "currentColor" }} />,
    },
  ];
  const card = cards[at], last = at === cards.length - 1;
  const finish = () => {
    markFirstTripSeen();
    onDone();
  };

  return (
    <div className="lv-page lv-fit lv-finding lv-guide">
      <div className="lv-guide__top">
        <span className="lv-guide__search" role="status">
          {search === "running" ? <span className="sdw-btn__spin" style={{ width: 14, height: 14 }} /> : <Icon name={search === "ready" ? "check" : "cloud-off"} size="sm" />}
          {search === "running" ? "Finding your windows" : search === "ready" ? "Your top 3 are ready" : "The search hit a snag"}
        </span>
        <button type="button" className="sdw-topbar__link" onClick={finish}>Skip</button>
      </div>
      <div className="lv-guide__art" aria-hidden="true" style={{ background: `var(--sticker-${card.hue}-fill)`, color: `var(--sticker-${card.hue}-ink)` }}>{card.art}</div>
      <div className="lv-guide__text" aria-live="polite">
        <h1 className="display-l" style={{ margin: 0 }}>{card.title}</h1>
        <p>{card.body}</p>
      </div>
      <div className="lv-onb-foot">
        <div className="lv-dots" aria-hidden="true">{cards.map((c, i) => <span key={c.title} data-on={i === at} />)}</div>
        {!last ? <Button variant="primary" size="lg" block onClick={() => setAt(at + 1)}>Next</Button>
          : search === "ready" ? <LinkButton href={`/trips/${trip.id}`} variant="accent" size="lg" block onClick={markFirstTripSeen}>See your top 3</LinkButton>
          : <Button variant="primary" size="lg" block onClick={finish}>{search === "running" ? "Watch it search" : "See what happened"}</Button>}
      </div>
    </div>
  );
}

/** Where the trip is kept, drawn as the screen it's on: the home screen on a phone, the sidebar from 640px. */
function HomePicture({ trip }: { trip: Trip }) {
  return (
    <div className="lv-guide__home">
      <span className="lv-brand">Leave</span>
      <span className="lv-guide__trip">
        <DestinationStamp name={trip.name} motif={ACTIVITY_ICON[trip.activity]} hue={tripHue(trip)} size="sm" filled tilt />
        <span>
          <b>{trip.name}</b>
          <small>{rangeLabel(trip)}</small>
        </span>
      </span>
      <span className="lv-guide__dock lv-only-mobile">
        <span data-on><Icon name="house" /></span>
        <span><Icon name="calendar-days" /></span>
        <span><Icon name="message-circle" /></span>
      </span>
    </div>
  );
}
