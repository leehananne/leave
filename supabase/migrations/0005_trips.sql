-- Saving trips (D-016): the add-trip form writes here; the fare job (next) fills prices and refresh status.

alter table trips
  -- Shown on the stamp, e.g. 日本.
  add column local_name text,
  -- Departure months to search (1–12). Null: every day from earliest to latest.
  add column months int[],
  -- Last successful fare refresh; null until the first one.
  add column fetched_at timestamptz,
  -- Why the latest refresh failed; the app keeps showing the last good prices.
  add column refresh_error text,
  -- Why no window could be priced, e.g. no allowlisted airline flies the route.
  add column no_fares_reason text,
  add column updated_at timestamptz not null default now();

alter table trips
  add constraint trips_activity_check check (activity in ('foliage', 'skiing', 'beach', 'food', 'city', 'hiking')),
  add constraint trips_dates_check check (earliest <= latest),
  add constraint trips_lengths_check check (cardinality(length_days) > 0 and 1 < all (length_days) and 30 >= all (length_days)),
  add constraint trips_destinations_check check (cardinality(destinations) > 0),
  add constraint trips_months_check check (months is null or (cardinality(months) > 0 and months <@ '{1,2,3,4,5,6,7,8,9,10,11,12}'::int[]));

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger trips_touch before update on trips for each row execute function public.touch_updated_at();

-- Same as settings (0004): `with check` so inserts and updates must be your own rows too.
drop policy own_trips on trips;
create policy own_trips on trips for all using (owner = auth.uid()) with check (owner = auth.uid());

create index trips_owner_idx on trips (owner, created_at);
