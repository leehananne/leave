-- Trips that are hard to reach (D-021): which airlines to turn on when none of the person's fly there, and how many
-- stops the prices have when nothing fits the trip's own limit.

alter table trips
  -- [{ codes, with, alliance?, price, stops }], set by the fare job with no_fares_reason
  add column airline_ideas jsonb,
  add column widened_stops smallint;

-- As in 0007, plus the two columns above: both describe the last fare check, so they go when its prices do.
create or replace function public.trips_reset_fares()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.destinations, new.length_days, new.earliest, new.latest, new.months, new.max_stops, new.cabin, new.origin,
      new.adults, new.children, new.infants_seat, new.infants_lap, new.school_holidays)
     is distinct from (old.destinations, old.length_days, old.earliest, old.latest, old.months, old.max_stops, old.cabin, old.origin,
      old.adults, old.children, old.infants_seat, old.infants_lap, old.school_holidays) then
    new.last_refresh_id := null;
    new.fetched_at := null;
    new.refresh_error := null;
    new.no_fares_reason := null;
    new.airline_ideas := null;
    new.widened_stops := null;
  end if;
  return new;
end;
$$;

-- As in 0006, plus each priced journey's flights, so the app can show them leg by leg.
create or replace view trip_fares with (security_invoker = true) as
select
  w.trip_id,
  s.refresh_id,
  s.stage,
  w.depart,
  w."return" as ret,
  s.fetched_at,
  s.price_sgd,
  s.marketing_carriers,
  s.operating_carriers,
  s.stops,
  s.via,
  s.duration_min,
  s.price_level,
  s.depart_time,
  s.price_history,
  s.raw -> 'segments' as segments
from trips t
join fare_snapshots s on s.refresh_id = t.last_refresh_id
join windows w on w.id = s.window_id and w.trip_id = t.id;
