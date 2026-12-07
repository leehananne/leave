-- Leave balance (docs/domain-rules.md §5, D-012): per-person rules on `settings`, one row per leave year.

alter table settings
  add column leave_year_start_month int not null default 1 check (leave_year_start_month between 1 and 12),
  -- null = every unused day carries over; 0 = none.
  add column carry_cap numeric check (carry_cap is null or carry_cap >= 0),
  -- 'MM-DD' in the following leave year; null = carried days never expire.
  add column carry_expiry text check (carry_expiry is null or carry_expiry ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  add column leave_reserve numeric not null default 0 check (leave_reserve >= 0);

alter table settings alter column carry_cap set default 0;
comment on column settings.annual_leave is 'Days a year from the contract; leave_years.entitlement overrides it for one year.';

create table leave_years (
  owner uuid not null default auth.uid() references auth.users,
  -- Calendar year the leave year starts in.
  year int not null,
  entitlement numeric check (entitlement is null or entitlement >= 0),
  carried_in numeric check (carried_in is null or carried_in >= 0),
  taken numeric not null default 0 check (taken >= 0),
  -- When taken/adjustment were last read off the HR system; booked trips before it are already in taken.
  taken_as_of date,
  adjustment numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (owner, year)
);

alter table leave_years enable row level security;
create policy own_leave_years on leave_years for all using (owner = auth.uid()) with check (owner = auth.uid());
