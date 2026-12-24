-- The apps read lat/lng from provider_locations, but only the PostGIS "location" existed,
-- so every clinic page got 0,0 and "Directions" pointed into the sea.
alter table public.provider_locations
  add column if not exists lat double precision
    generated always as (st_y(location::geometry)) stored,
  add column if not exists lng double precision
    generated always as (st_x(location::geometry)) stored;
