-- Travellers (D-020): the people someone travels with, who's going on each trip, and what that means for the search.
-- An age group instead of a birthday, and the choices behind a picture instead of an image: nothing more is needed.

create table people (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  -- The account owner's own row, for their picture. They're always going, so trips never list it.
  is_me boolean not null default false,
  name text check (length(name) between 1 and 40),
  age_group text not null default 'adult' check (age_group in ('baby', 'child', 'teen', 'adult', 'senior')),
  -- Preferences. The app offers the ones that fit the age group and ignores the rest.
  on_lap boolean not null default false,
  mild_months boolean not null default false,
  easy_journeys boolean not null default false,
  school_holidays boolean not null default false,
  -- {"style": "letter" | "doodle", "hue": "sky", "hair": "bob", "extras": ["glasses"]}
  picture jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index people_owner_idx on people (owner, created_at);
create unique index people_one_me on people (owner) where is_me;

alter table people enable row level security;
create policy own_people on people for all using (owner = auth.uid()) with check (owner = auth.uid());
create trigger people_touch before update on people for each row execute function public.touch_updated_at();

alter table trips
  -- Who else is going: people.id. The owner is always going and isn't listed.
  add column people uuid[] not null default '{}',
  -- Worked out from `people` by trips_party below, never written by the app. Google Flights' passenger types:
  -- adults 12 and over, children 2 to 11, infants under 2 in their own seat or on a lap. The owner is one adult.
  add column adults int not null default 1,
  add column children int not null default 0,
  add column infants_seat int not null default 0,
  add column infants_lap int not null default 0,
  -- Someone going only travels in the school holidays, so only those dates are searched.
  add column school_holidays boolean not null default false,
  -- Off: ignore the weather on this trip, even for people who favour milder months.
  add column mild_months boolean not null default true,
  -- Google Flights' limits for one search.
  add constraint trips_party_size check (adults + children + infants_seat + infants_lap <= 9),
  add constraint trips_lap_infants check (infants_lap <= adults);

-- Counts the trip's seats from who's going. Ids that aren't the owner's people are dropped. Booked and past trips
-- keep the party they had. Runs before trips_reset_fares (triggers fire in name order), which compares the result.
create function public.trips_party()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status <> 'watching' then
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
create trigger trips_party before insert or update of people, status on trips
  for each row execute function public.trips_party();

-- Changing someone's age group or preferences, or removing them, changes the trips they're on.
create function public.people_changed()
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
    update public.trips set people = people where owner = new.owner and new.id = any (people) and status = 'watching';
  end if;
  return new;
end;
$$;
create trigger people_changed after update or delete on people for each row execute function public.people_changed();

-- As in 0006, plus who's going: fares are for the whole group, so a different group needs new ones.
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
  end if;
  return new;
end;
$$;

grant select, insert, update, delete on people to authenticated;
-- The fare job ranks with everyone's preferences.
grant select on people to service_role;
