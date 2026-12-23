-- Special leave (D-025): days given around a date, like birthday leave, used near it and before annual leave.

alter table extra_days_off
  -- When it can be used, around `date`: that day, the same month, a week, two weeks or a month either side, or a range.
  add column rule text check (rule in ('day', 'month', 'week', 'fortnight', 'monthEither', 'dates')),
  add column use_from date,
  add column use_to date,
  add column yearly boolean;

-- 0003 didn't name its checks on `kind`, so find them by what they say.
do $$
declare
  c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.extra_days_off'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%floating%'
  loop
    execute format('alter table public.extra_days_off drop constraint %I', c);
  end loop;
end;
$$;

alter table extra_days_off
  add constraint extra_days_off_kind check (kind in ('fixed', 'floating', 'special')),
  add constraint extra_days_off_shape check (
    case kind
      when 'fixed' then date is not null and portion is not null and num_nonnulls(year, days, rule, use_from, use_to, yearly) = 0
      when 'floating' then year is not null and days is not null and num_nonnulls(date, portion, rule, use_from, use_to, yearly) = 0
      when 'special' then num_nulls(date, days, rule, yearly) = 0 and num_nonnulls(portion, year) = 0
        and case when rule = 'dates' then num_nulls(use_from, use_to) = 0 and use_to >= use_from else num_nonnulls(use_from, use_to) = 0 end
    end
  );

-- As in 0004, with the new extra_days_off columns.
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
  insert into public.extra_days_off (id, owner, name, kind, date, portion, year, days, rule, use_from, use_to, yearly)
    select e.id, me, e.name, e.kind, e.date, e.portion, e.year, e.days, e.rule, e.use_from, e.use_to, e.yearly
    from jsonb_populate_recordset(null::public.extra_days_off, coalesce(payload -> 'extra_days_off', '[]')) e;

  delete from public.user_holidays where owner = me;
  insert into public.user_holidays (owner, date, name)
    select me, h.date, h.name
    from jsonb_populate_recordset(null::public.user_holidays, coalesce(payload -> 'user_holidays', '[]')) h;
end;
$$;

revoke all on function public.save_settings(jsonb) from public, anon;
grant execute on function public.save_settings(jsonb) to authenticated;
