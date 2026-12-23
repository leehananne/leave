"use client";

import { useEffect, useState } from "react";
import { airlineName, flightTime, sharedAlliance, waits, type Segment } from "@/lib/domain";
import { loadPlaces } from "@/lib/data/place-search";
import { AirlineLogo } from "./airlines";

/** "7 h", "2 h 30". */
export const hours = (min: number) => flightTime(min).replace(" h 00", " h");

/** City names for airport codes; the code itself until the names load. */
function useCityNames(): (code: string) => string {
  const [names, setNames] = useState<Map<string, string>>();
  useEffect(() => {
    let live = true;
    loadPlaces().then((index) => {
      if (live) setNames(new Map(index.cities.flatMap((c) => c.airports.map((a) => [a.code, c.label] as const))));
    }, () => {});
    return () => { live = false; };
  }, []);
  return (code) => names?.get(code) ?? code;
}

/** Every flight on the way out and the waits between, for journeys with 2 stops or more. */
export function Journey({ segments }: { segments: Segment[] }) {
  const city = useCityNames();
  const between = waits(segments);
  return (
    <ol className="lv-legs">
      {segments.map((s, i) => {
        const wait = between[i - 1];
        return (
          <li key={s.from + s.departs}>
            {wait && (
              <span className="lv-legs__wait">
                {hours(wait.minutes)} in {city(wait.from)}{wait.from !== wait.to && `, then on from ${city(wait.to) === city(wait.from) ? wait.to : city(wait.to)}`}
              </span>
            )}
            <span className="lv-legs__leg">
              <AirlineLogo code={s.operating} size={30} />
              <span>
                <span className="sdw-airline__name">{city(s.from)} → {city(s.to)}</span>
                <span className="sdw-airline__sub">{[s.airline ?? airlineName(s.operating), s.minutes && hours(s.minutes)].filter(Boolean).join(" · ")}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The flights to list one by one, if there are enough to need it. */
export const legsOf = (w: { stops: number; segments?: Segment[] }) => (w.stops >= 2 && w.segments?.length ? w.segments : undefined);

export const allianceNote = (segments: Segment[]) => {
  const alliance = sharedAlliance(segments);
  return alliance && `${alliance} all the way`;
};
