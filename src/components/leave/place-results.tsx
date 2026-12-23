import { useState } from "react";
import type { CityAirports, PlaceResults } from "@/lib/data/place-search";
import { Icon } from "@/components/ui";

function Row({ icon, name, note, code, on, open, depth = 0, onClick }: {
  icon: string; name: string; note?: string; code?: string;
  /** Picked or not; unset for a row that only opens or searches. */
  on?: boolean;
  open?: boolean; depth?: number; onClick: () => void;
}) {
  return (
    <button type="button" className="lv-place" data-depth={depth || undefined} aria-pressed={on} aria-expanded={open} onClick={onClick}>
      <span className="lv-place__icon"><Icon name={icon} size="sm" /></span>
      <span className="lv-place__text">
        <span className="lv-place__name">{name}</span>
        {note && <span className="lv-place__note">{note}</span>}
      </span>
      {on ? <span className="lv-place__on"><Icon name="check" size="sm" /></span>
        : open !== undefined ? <Icon name={open ? "chevron-up" : "chevron-down"} size="sm" />
        : code && <span className="lv-place__code">{code}</span>}
    </button>
  );
}

/** The list under "Where to?" (D-021): countries to look in, cities, and the airports of a city that has several. */
export function PlaceResultList({ results, query, picked, onCountry, onPick }: {
  results: PlaceResults;
  query: string;
  /** Airport codes on the trip. */
  picked: string[];
  onCountry: (name: string) => void;
  onPick: (city: CityAirports, code?: string) => void;
}) {
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const q = query.trim().toLowerCase();
  const has = (code: string) => picked.includes(code);

  return (
    <div className="lv-places" role="group" aria-label="Places">
      {results.heading && <p className="lv-places__head"><Icon name="globe" size="sm" /><b>{results.heading}</b> · pick one or more</p>}
      {results.countries.map((c) => <Row key={c} icon="globe" name={c} note="Country" onClick={() => onCountry(c)} />)}
      {results.cities.map(({ city, only }, i) => {
        const id = `${city.countryCode} ${city.label}`;
        const single = city.airports.length === 1 ? city.airports[0] : city.airports.find((a) => a.code === only);
        if (single) {
          const own = city.airports.length === 1;
          const at = own ? [single.name, city.country === city.label ? "" : city.country] : [city.label, city.country];
          return (
            <Row key={id} icon={own ? "map-pin" : "plane"} name={own ? city.label : single.name || city.label} note={at.filter(Boolean).join(", ")} code={single.code} on={has(single.code)}
              onClick={() => onPick(city, single.code)} />
          );
        }
        // Open to begin with: a country's first city, and a city that's being typed.
        const open = toggled[id] ?? (results.heading ? i === 0 : q.length >= 3 && i === 0);
        const count = city.airports.filter((a) => has(a.code)).length, all = count === city.airports.length;
        return (
          <div key={id} className="lv-places__city">
            <Row icon="map-pin" name={city.label} open={open}
              note={[results.heading ? "" : city.country, count ? all ? (count === 2 ? "Both airports" : `All ${count} airports`) : `${count} of ${city.airports.length} airports` : `${city.airports.length} airports`].filter(Boolean).join(" · ")}
              onClick={() => setToggled({ ...toggled, [id]: !open })} />
            {open && <Row depth={1} icon="map-pin" name={`All ${city.label} airports`} note={city.airports.map((a) => a.code).join(", ")} on={all} onClick={() => onPick(city)} />}
            {open && city.airports.map((a) => (
              <Row key={a.code} depth={1} icon="plane" name={a.name || city.label} code={a.code} on={!all && has(a.code)} onClick={() => onPick(city, a.code)} />
            ))}
          </div>
        );
      })}
      {results.more > 0 && <p className="lv-places__more">And {results.more} more. Type a city to find it.</p>}
    </div>
  );
}
