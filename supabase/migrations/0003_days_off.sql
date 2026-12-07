-- Employer days off and one-off holidays (docs/domain-rules.md §1.2–1.5, D-006 revised, D-013).

-- Saturday holidays: pay (default) | company names the day | person chooses the day.
alter table settings drop constraint if exists settings_saturday_ph_policy_check;
update settings set saturday_ph_policy = case saturday_ph_policy when 'in_lieu' then 'company' else 'pay' end
  where saturday_ph_policy in ('none', 'in_lieu');
alter table settings alter column saturday_ph_policy set default 'pay';
alter table settings add constraint settings_saturday_ph_policy_check check (saturday_ph_policy in ('pay', 'company', 'choose'));

-- With 'company': Saturday holiday date → the weekday the employer gives off instead.
alter table settings drop column in_lieu_dates;
alter table settings add column in_lieu jsonb not null default '{}';

create table extra_days_off (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users,
  name text not null,
  kind text not null check (kind in ('fixed', 'floating')),
  -- fixed: a date and a full (1) or half (0.5) day
  date date,
  portion numeric check (portion in (0.5, 1)),
  -- floating: days added to one leave year's balance
  year int,
  days numeric check (days > 0),
  check ((kind = 'fixed' and date is not null and portion is not null and year is null and days is null)
      or (kind = 'floating' and year is not null and days is not null and date is null and portion is null))
);
create index on extra_days_off (owner);

create table user_holidays (
  owner uuid not null default auth.uid() references auth.users,
  date date not null,
  name text not null,
  primary key (owner, date)
);

alter table extra_days_off enable row level security;
alter table user_holidays enable row level security;
create policy own_extra_days_off on extra_days_off for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy own_user_holidays on user_holidays for all using (owner = auth.uid()) with check (owner = auth.uid());
