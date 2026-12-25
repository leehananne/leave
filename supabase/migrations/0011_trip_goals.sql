-- More than one goal per trip (D-030). `activity` stays the main one, which the stamp shows; these are the others.

alter table trips
  add column also_for text[] not null default '{}',
  add constraint trips_also_for_check check (
    also_for <@ array['foliage', 'skiing', 'beach', 'food', 'city', 'hiking']
    and cardinality(also_for) <= 2
    and activity <> all (also_for)
  );
