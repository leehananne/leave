-- Fare refresh job (D-017): one row per run, snapshots tied to their run, and a view of each trip's latest prices.
-- The job writes with the secret key (service role); people only read, through row-level security.

create table fare_refreshes (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  -- saved: right after the trip was added or edited; scheduled: the daily cron; manual: "Check prices now".
  reason text not null check (reason in ('saved', 'scheduled', 'manual')),
  status text not null default 'running' check (status in ('running', 'done', 'failed', 'superseded')),
  -- Progress for the "finding windows" screen.
  stage text not null default 'screening' check (stage in ('screening', 'pricing', 'ranking', 'done')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- The trip's search fields when the run started; if they change mid-run, the results are dropped (superseded).
  search_key text not null,
  windows int,
  screened int,
  priced int,
  -- Billable SerpApi searches this run used, for the monthly allowance.
  searches int not null default 0,
  error text
);
create index fare_refreshes_trip_idx on fare_refreshes (trip_id, started_at desc);
create index fare_refreshes_started_idx on fare_refreshes (started_at);

alter table fare_refreshes enable row level security;
create policy own_refreshes on fare_refreshes for select using (
  exists (select 1 from trips t where t.id = trip_id and t.owner = auth.uid()));

alter table fare_snapshots
  add column refresh_id uuid references fare_refreshes on delete cascade,
  -- Layover airports, in order.
  add column via text[] not null default '{}',
  -- Google's price history for the search: [{"date": "2027-01-01", "price": 612}, …], about 60 days.
  add column price_history jsonb;
create index fare_snapshots_refresh_idx on fare_snapshots (refresh_id);

alter table rankings add column refresh_id uuid references fare_refreshes on delete cascade;

-- The run whose prices the app shows; set by the job when a run finishes.
alter table trips add column last_refresh_id uuid references fare_refreshes on delete set null;

-- Changing what a trip searches for drops its prices, so old fares never show against new dates.
create or replace function public.trips_reset_fares()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.destinations, new.length_days, new.earliest, new.latest, new.months, new.max_stops, new.cabin, new.origin)
     is distinct from (old.destinations, old.length_days, old.earliest, old.latest, old.months, old.max_stops, old.cabin, old.origin) then
    new.last_refresh_id := null;
    new.fetched_at := null;
    new.refresh_error := null;
    new.no_fares_reason := null;
  end if;
  return new;
end;
$$;
create trigger trips_reset_fares before update on trips for each row execute function public.trips_reset_fares();

-- Each trip's latest prices: the snapshots of its last finished run. security_invoker, so the caller's row-level
-- security applies to every table underneath.
create view trip_fares with (security_invoker = true) as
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
  s.price_history
from trips t
join fare_snapshots s on s.refresh_id = t.last_refresh_id
join windows w on w.id = s.window_id and w.trip_id = t.id;

grant select on fare_refreshes, trip_fares to authenticated;

-- The job's key. Explicit, like 0004, so it doesn't depend on the project's default privileges.
grant usage on schema public to service_role;
grant select on settings, leave_years, extra_days_off, user_holidays to service_role;
grant select, update on trips to service_role;
grant select, insert, update, delete on windows, fare_snapshots, rankings, fare_refreshes to service_role;
grant select on trip_fares to service_role;
