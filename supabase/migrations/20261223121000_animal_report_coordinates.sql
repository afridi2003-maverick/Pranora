-- The API returned a report's place as an opaque binary value, so staff could not use it
-- to look up rescuers near the animal. Expose plain coordinates to people who may
-- already read the report; the public lost & found view still shows only a ~1 km area.
alter table public.animal_reports
  add column if not exists lat double precision generated always as (st_y(location::geometry)) stored,
  add column if not exists lng double precision generated always as (st_x(location::geometry)) stored;
