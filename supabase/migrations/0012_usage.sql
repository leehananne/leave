-- How often Leave is used and what it costs to run (D-031): counts per person per day, never what anyone typed.
-- Kept apart from trips and fare_refreshes, whose rows go when a trip is deleted.

create table usage_days (
  owner uuid not null references auth.users on delete cascade,
  -- The day in Singapore.
  day date not null,
  -- Times Leave was opened: coming back after 30 minutes away counts as another.
  opens int not null default 0,
  last_seen_at timestamptz,
  chat_messages int not null default 0,
  -- Of those, the ones that got an error instead of a reply.
  chat_failed int not null default 0,
  claude_usd numeric not null default 0,
  fare_checks int not null default 0,
  -- Billable SerpApi searches those checks used.
  searches int not null default 0,
  primary key (owner, day)
);

-- People can read their own counts. Only the functions below write them.
alter table usage_days enable row level security;
create policy own_usage on usage_days for select using (owner = auth.uid());
revoke all on usage_days from anon, authenticated;
grant select on usage_days to authenticated;

/** Called by the app each time it comes to the front. Counts for the signed-in person only. */
create or replace function public.count_open()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.usage_days as u (owner, day, opens, last_seen_at)
    values (auth.uid(), (now() at time zone 'Asia/Singapore')::date, 1, now())
  on conflict (owner, day) do update set
    opens = u.opens + case when u.last_seen_at > now() - interval '30 minutes' then 0 else 1 end,
    last_seen_at = now();
end;
$$;
revoke execute on function public.count_open() from public, anon;
grant execute on function public.count_open() to authenticated;

/** One chat message, counted by the chat route with the secret key. */
create or replace function public.count_chat(person uuid, failed boolean, usd numeric)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.usage_days as u (owner, day, chat_messages, chat_failed, claude_usd)
    values (person, (now() at time zone 'Asia/Singapore')::date, 1, failed::int, usd)
  on conflict (owner, day) do update set
    chat_messages = u.chat_messages + 1,
    chat_failed = u.chat_failed + excluded.chat_failed,
    claude_usd = u.claude_usd + excluded.claude_usd;
$$;
revoke execute on function public.count_chat(uuid, boolean, numeric) from public, anon, authenticated;
grant execute on function public.count_chat(uuid, boolean, numeric) to service_role;

-- Every fare check, however it ends, counts on the day it started.
create or replace function public.fare_refreshes_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usage_days as u (owner, day, fare_checks, searches)
    select t.owner, (new.started_at at time zone 'Asia/Singapore')::date, 1, new.searches
    from public.trips t where t.id = new.trip_id
  on conflict (owner, day) do update set
    fare_checks = u.fare_checks + 1,
    searches = u.searches + excluded.searches;
  return null;
end;
$$;
revoke execute on function public.fare_refreshes_count() from public, anon, authenticated;
create trigger fare_refreshes_count after update of status on fare_refreshes
  for each row when (old.status = 'running' and new.status <> 'running') execute function public.fare_refreshes_count();

-- The checks so far, for trips that still exist.
insert into usage_days (owner, day, fare_checks, searches)
  select t.owner, (r.started_at at time zone 'Asia/Singapore')::date, count(*), sum(r.searches)
  from fare_refreshes r join trips t on t.id = r.trip_id
  where r.status <> 'running'
  group by 1, 2;

-- To read in Supabase. These show everyone's email, so they're in a schema the API doesn't serve and no app role can use.
create schema reports;
revoke all on schema reports from public;

create view reports.usage_by_person as
  select
    p.email,
    count(*) filter (where u.opens > 0 and u.day > (now() at time zone 'Asia/Singapore')::date - 30) as days_used_last_30,
    max(u.last_seen_at) at time zone 'Asia/Singapore' as last_seen,
    (select count(*) from public.trips t where t.owner = p.id) as trips_now,
    coalesce(sum(u.opens), 0) as opens,
    coalesce(sum(u.chat_messages), 0) as chat_messages,
    coalesce(sum(u.chat_failed), 0) as chat_failed,
    coalesce(sum(u.fare_checks), 0) as fare_checks,
    coalesce(sum(u.searches), 0) as searches,
    round(coalesce(sum(u.claude_usd), 0), 2) as claude_usd
  from auth.users p left join public.usage_days u on u.owner = p.id
  group by p.id, p.email
  order by last_seen desc nulls last, p.email;

create view reports.usage_by_week as
  select
    date_trunc('week', u.day)::date as week_from,
    p.email,
    count(*) filter (where u.opens > 0) as days_used,
    sum(u.opens) as opens,
    sum(u.chat_messages) as chat_messages,
    sum(u.chat_failed) as chat_failed,
    sum(u.fare_checks) as fare_checks,
    sum(u.searches) as searches,
    round(sum(u.claude_usd), 2) as claude_usd
  from public.usage_days u join auth.users p on p.id = u.owner
  group by 1, p.id, p.email
  order by 1 desc, p.email;
