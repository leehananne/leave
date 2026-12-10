-- Sign-in (S4): settings, leave years, extra days off and added holidays move from the browser to here.
-- One settings row per person; save_settings() writes the whole picture in one transaction.

alter table settings add constraint settings_owner_key unique (owner);
-- The leave stepper moves in whole days today, but HR figures can be fractional.
alter table settings alter column annual_leave type numeric;
alter table settings
  add column theme text not null default 'auto' check (theme in ('auto', 'light', 'dark')),
  -- Set when the person finishes first-run setup; until then the app sends them back to it.
  add column onboarded_at timestamptz,
  add column updated_at timestamptz not null default now();

-- RLS already limits rows to their owner; `with check` makes inserts and updates say so explicitly too.
drop policy own_settings on settings;
create policy own_settings on settings for all using (owner = auth.uid()) with check (owner = auth.uid());

-- Explicit grants, so access doesn't depend on the project's default privileges for new tables.
grant usage on schema public to authenticated;
grant select, insert, update, delete on settings, leave_years, extra_days_off, user_holidays, trips, windows, chat_messages to authenticated;
grant select on fare_snapshots, rankings, holidays, season_scores to authenticated;

/**
 * Replaces the signed-in person's settings, leave years, extra days off and added holidays with `payload`:
 *   { settings: {column: value, …}, leave_years: [...], extra_days_off: [...], user_holidays: [...] }
 * Runs as the caller (security invoker), so row-level security still applies. onboarded_at is never cleared.
 */
create or replace function public.save_settings(payload jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.settings := jsonb_populate_record(null::public.settings, payload -> 'settings');
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.settings as t (
    owner, home_airport, annual_leave, allowlist, lambda, mu, rho, tau,
    saturday_ph_policy, in_lieu, departure_day_policy, return_day_policy,
    diversity_days, shortlist_k, max_stops,
    leave_year_start_month, carry_cap, carry_expiry, leave_reserve,
    theme, onboarded_at, updated_at
  ) values (
    me, s.home_airport, s.annual_leave, s.allowlist, s.lambda, s.mu, s.rho, s.tau,
    s.saturday_ph_policy, coalesce(s.in_lieu, '{}'), s.departure_day_policy, s.return_day_policy,
    s.diversity_days, s.shortlist_k, s.max_stops,
    s.leave_year_start_month, s.carry_cap, s.carry_expiry, s.leave_reserve,
    s.theme, s.onboarded_at, now()
  )
  on conflict (owner) do update set
    home_airport = excluded.home_airport,
    annual_leave = excluded.annual_leave,
    allowlist = excluded.allowlist,
    lambda = excluded.lambda,
    mu = excluded.mu,
    rho = excluded.rho,
    tau = excluded.tau,
    saturday_ph_policy = excluded.saturday_ph_policy,
    in_lieu = excluded.in_lieu,
    departure_day_policy = excluded.departure_day_policy,
    return_day_policy = excluded.return_day_policy,
    diversity_days = excluded.diversity_days,
    shortlist_k = excluded.shortlist_k,
    max_stops = excluded.max_stops,
    leave_year_start_month = excluded.leave_year_start_month,
    carry_cap = excluded.carry_cap,
    carry_expiry = excluded.carry_expiry,
    leave_reserve = excluded.leave_reserve,
    theme = excluded.theme,
    onboarded_at = coalesce(t.onboarded_at, excluded.onboarded_at),
    updated_at = now();

  delete from public.leave_years where owner = me;
  insert into public.leave_years (owner, year, entitlement, carried_in, taken, taken_as_of, adjustment)
    select me, y.year, y.entitlement, y.carried_in, coalesce(y.taken, 0), y.taken_as_of, coalesce(y.adjustment, 0)
    from jsonb_populate_recordset(null::public.leave_years, coalesce(payload -> 'leave_years', '[]')) y;

  delete from public.extra_days_off where owner = me;
  insert into public.extra_days_off (id, owner, name, kind, date, portion, year, days)
    select e.id, me, e.name, e.kind, e.date, e.portion, e.year, e.days
    from jsonb_populate_recordset(null::public.extra_days_off, coalesce(payload -> 'extra_days_off', '[]')) e;

  delete from public.user_holidays where owner = me;
  insert into public.user_holidays (owner, date, name)
    select me, h.date, h.name
    from jsonb_populate_recordset(null::public.user_holidays, coalesce(payload -> 'user_holidays', '[]')) h;
end;
$$;

revoke all on function public.save_settings(jsonb) from public, anon;
grant execute on function public.save_settings(jsonb) to authenticated;
