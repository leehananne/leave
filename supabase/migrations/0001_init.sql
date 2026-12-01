-- Leave — initial schema (docs/architecture.md §4). Single user; RLS on every table.
-- Ranking inputs are stored so every ranking is reproducible (D-001, D-002).

create table settings (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users,
  home_airport text not null default 'SIN',
  annual_leave int not null default 18,
  allowlist text[] not null,
  lambda numeric not null default 200,
  mu numeric not null default 600,
  rho numeric not null default 80,
  tau numeric not null default 15,
  saturday_ph_policy text not null default 'none' check (saturday_ph_policy in ('none', 'in_lieu')),
  in_lieu_dates date[] not null default '{}',
  departure_day_policy text not null default 'evening' check (departure_day_policy in ('evening', 'full', 'half')),
  return_day_policy text not null default 'full' check (return_day_policy in ('full', 'half')),
  diversity_days int not null default 7,
  shortlist_k int not null default 10,
  max_stops int not null default 1
);

create table trips (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users,
  name text not null,
  country_code char(2) not null,
  hue text,
  origin text not null default 'SIN',
  destinations text[] not null,
  length_days int[] not null,
  earliest date not null,
  latest date not null,
  activity text not null,
  intent_text text,
  cabin text not null default 'economy',
  max_stops int not null default 1,
  max_leave numeric,
  status text not null default 'watching' check (status in ('watching', 'paused', 'booked', 'past')),
  created_at timestamptz not null default now()
);

create table holidays (
  date date not null,
  name text not null,
  observed_date date not null,
  year int not null,
  source_url text not null,
  fetched_at timestamptz not null,
  primary key (date, name)
);

create table windows (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  depart date not null,
  return date not null,
  days_off int not null,
  leave_days numeric not null,
  holidays_covered text[] not null default '{}',
  unique (trip_id, depart, return)
);

-- Append-only price history: every fetch is a new row.
create table fare_snapshots (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references windows on delete cascade,
  source text not null,
  stage text not null check (stage in ('screen', 'detail', 'confirm')),
  fetched_at timestamptz not null default now(),
  price_native numeric not null,
  currency char(3) not null,
  price_sgd numeric not null,
  fx_rate numeric not null,
  marketing_carriers text[] not null default '{}',
  operating_carriers text[] not null default '{}',
  stops int,
  duration_min int,
  price_level text,
  depart_time time,
  bags_included boolean,
  deep_link text,
  raw jsonb -- pruned after 30 days
);
create index on fare_snapshots (window_id, fetched_at desc);

create table season_scores (
  destination text not null,
  month int not null check (month between 1 and 12),
  activity text not null,
  score numeric not null check (score between 0 and 1),
  rationale text,
  crowd_flag boolean not null default false,
  source text not null check (source in ('llm', 'manual')),
  updated_at timestamptz not null default now(),
  primary key (destination, month, activity)
);

create table rankings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  computed_at timestamptz not null default now(),
  window_id uuid not null references windows on delete cascade,
  rank int not null,
  cost numeric not null,
  components jsonb not null,
  archetypes text[] not null default '{}',
  dominated boolean not null default false
);

create table chat_messages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips on delete cascade,
  role text not null,
  content text not null,
  tool_calls jsonb,
  created_at timestamptz not null default now()
);

alter table settings enable row level security;
alter table trips enable row level security;
alter table windows enable row level security;
alter table fare_snapshots enable row level security;
alter table rankings enable row level security;
alter table chat_messages enable row level security;
alter table holidays enable row level security;
alter table season_scores enable row level security;

create policy own_settings on settings for all using (owner = auth.uid());
create policy own_trips on trips for all using (owner = auth.uid());
create policy own_windows on windows for all using (exists (select 1 from trips t where t.id = trip_id and t.owner = auth.uid()));
create policy own_snapshots on fare_snapshots for select using (
  exists (select 1 from windows w join trips t on t.id = w.trip_id where w.id = window_id and t.owner = auth.uid()));
create policy own_rankings on rankings for select using (exists (select 1 from trips t where t.id = trip_id and t.owner = auth.uid()));
create policy own_chat on chat_messages for all using (trip_id is null or exists (select 1 from trips t where t.id = trip_id and t.owner = auth.uid()));
create policy read_holidays on holidays for select using (auth.role() = 'authenticated');
create policy read_seasons on season_scores for select using (auth.role() = 'authenticated');
-- fare_snapshots, rankings, holidays and season_scores are written by scheduled jobs with the service role.
