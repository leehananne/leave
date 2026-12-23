-- Booking a window, pausing a trip, and the Updates page (D-023).

alter table trips
  -- { depart, ret, destinationCode, carrier?, outTime?, backTime?, paid? }. Kept with the status, so one update moves
  -- the trip and its leave days together.
  add column booking jsonb,
  add constraint trips_booking_dates check (booking is null or (booking ? 'depart' and booking ? 'ret')),
  add constraint trips_booked_has_booking check (status <> 'booked' or booking is not null);

-- Updates the person has seen: everything up to this check. save_settings() doesn't touch it.
alter table settings add column updates_seen_at timestamptz;

-- As in 0007, but a paused trip can still be edited, so its party is worked out too. Booked and past trips keep theirs.
create or replace function public.trips_party()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status not in ('watching', 'paused') then
    return new;
  end if;
  select
    coalesce(array_agg(p.id order by p.created_at, p.id), '{}'),
    1 + count(*) filter (where p.age_group in ('teen', 'adult', 'senior')),
    count(*) filter (where p.age_group = 'child'),
    count(*) filter (where p.age_group = 'baby' and not p.on_lap),
    count(*) filter (where p.age_group = 'baby' and p.on_lap),
    coalesce(bool_or(p.school_holidays and p.age_group in ('child', 'teen')), false)
  into new.people, new.adults, new.children, new.infants_seat, new.infants_lap, new.school_holidays
  from public.people p
  where p.id = any (new.people) and p.owner = new.owner and not p.is_me;
  return new;
end;
$$;

create or replace function public.people_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.trips set people = array_remove(people, old.id) where owner = old.owner and old.id = any (people);
    return old;
  end if;
  if (new.age_group, new.on_lap, new.school_holidays) is distinct from (old.age_group, old.on_lap, old.school_holidays) then
    update public.trips set people = people
      where owner = new.owner and new.id = any (people) and status in ('watching', 'paused');
  end if;
  return new;
end;
$$;

-- What each finished check priced, for comparing one with the next. The same columns as trip_fares, which only has
-- the latest, plus the run. security_invoker, so the caller's row-level security applies to every table underneath.
create view fare_history with (security_invoker = true) as
select
  r.trip_id,
  r.id as refresh_id,
  r.finished_at,
  r.search_key,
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
from fare_refreshes r
join fare_snapshots s on s.refresh_id = r.id and s.stage <> 'screen'
join windows w on w.id = s.window_id
where r.status = 'done';

grant select on fare_history to authenticated;
