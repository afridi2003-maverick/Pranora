# Pranora — Backend Schema Document

Database: **Supabase PostgreSQL 15 + PostGIS**. Source of truth is `supabase/migrations/`; this document explains the design.
Related: [trd.md](./trd.md)

---

## 1. Conventions

- Table names: `snake_case`, plural. Primary keys: `id uuid default gen_random_uuid()`.
- Every table has `created_at timestamptz default now()`; mutable tables also have `updated_at` (trigger `set_updated_at`).
- Bilingual text: `name_bn`, `name_en` (at least one required). Clients pick by locale with fallback.
- Money: `numeric(10,2)` in BDT (৳).
- Time zone: store `timestamptz`; business hours as `time` interpreted in **Asia/Dhaka**.
- Soft delete where needed: `deleted_at timestamptz`.
- **RLS enabled on every table.**

---

## 2. Extensions

```sql
create extension if not exists postgis;
create extension if not exists pg_trgm;   -- fuzzy search (bn/en names)
create extension if not exists pg_cron;   -- reminders
```

---

## 3. Enums

```sql
create type user_role        as enum ('owner', 'rescuer', 'shelter', 'adoption_lister', 'vet', 'provider', 'admin', 'superadmin');
create type app_locale       as enum ('bn', 'en');
create type species_type     as enum ('dog', 'cat', 'bird', 'rabbit', 'fish', 'cow', 'goat', 'poultry', 'other');
create type pet_gender       as enum ('male', 'female', 'unknown');
create type provider_type    as enum ('vet_clinic', 'pet_hospital', 'govt_vet_hospital', 'freelance_vet',
                                      'groomer', 'pet_shop', 'boarding', 'trainer', 'sitter', 'pet_taxi', 'shelter');
create type verification_status as enum ('draft', 'pending', 'verified', 'rejected', 'suspended');
create type schedule_mode    as enum ('slot', 'serial');           -- hourly slots or সিরিয়াল numbers
create type booking_type     as enum ('slot', 'serial', 'home_visit', 'online', 'date_range', 'order', 'instant', 'listing');
create type booking_status   as enum ('pending', 'confirmed', 'in_progress', 'completed',
                                      'cancelled_by_owner', 'cancelled_by_provider', 'no_show', 'expired');
create type payment_method   as enum ('cash', 'bkash', 'nagad', 'rocket', 'card');
create type payment_status   as enum ('pending', 'paid', 'failed', 'refunded');
create type reminder_type    as enum ('vaccine', 'deworming', 'flea_tick', 'medicine', 'grooming', 'checkup', 'custom');
create type order_status     as enum ('placed', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned');

-- Adoption
create type adoption_listing_status     as enum ('draft', 'available', 'reserved', 'adopted', 'withdrawn', 'removed');
create type adoption_application_status as enum ('submitted', 'under_review', 'approved', 'rejected', 'withdrawn');
create type home_type                   as enum ('own_house', 'rented_house', 'own_flat', 'rented_flat', 'other');

-- Rescue
create type animal_report_kind as enum ('injured', 'lost', 'found', 'abandoned');  -- lost & found is part of rescue
create type urgency_level      as enum ('low', 'medium', 'high', 'critical');
create type rescue_status      as enum ('submitted', 'under_review', 'assigned', 'rescue_in_progress',
                                        'closed', 'rejected', 'duplicate');
create type assignment_status  as enum ('offered', 'accepted', 'declined', 'withdrawn');
create type rescue_outcome     as enum ('treated', 'sent_to_shelter', 'adopted', 'returned_to_owner',
                                        'released', 'died', 'not_found', 'other');

-- Moderation, AI, calls
create type report_target   as enum ('adoption_listing', 'animal_report', 'review', 'provider', 'user');
create type moderation_status as enum ('open', 'actioned', 'dismissed');
create type call_kind       as enum ('audio', 'video');
create type call_status     as enum ('ringing', 'ongoing', 'ended', 'missed', 'declined', 'failed');
```

The reporter-facing rescue status is a simplified mapping of `rescue_status`: `submitted` → জমা, `under_review`/`assigned` → দেখা হচ্ছে, `rescue_in_progress` → উদ্ধার চলছে, `closed`/`rejected`/`duplicate` → শেষ.

---

## 4. Tables

### 4.1 Locations (Bangladesh admin areas)

```sql
create table divisions (
  id smallint primary key,
  name_bn text not null,
  name_en text not null
);

create table districts (
  id smallint primary key,
  division_id smallint not null references divisions(id),
  name_bn text not null,
  name_en text not null
);

create table upazilas (
  id integer primary key,
  district_id smallint not null references districts(id),
  name_bn text not null,
  name_en text not null,
  center geography(Point, 4326)
);
```
Seeded with 8 divisions, 64 districts and all upazilas/thanas.

### 4.2 Users

```sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text unique,                 -- +8801XXXXXXXXX (login by phone OTP or email)
  email text unique,
  avatar_url text,
  locale app_locale not null default 'bn',
  district_id smallint references districts(id),
  push_token text,
  sms_opt_in boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  label text,                        -- বাসা / অফিস
  address_line text not null,
  upazila_id integer references upazilas(id),
  location geography(Point, 4326),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- One person can hold several roles (e.g. owner + rescuer).
create table user_roles (
  user_id uuid not null references profiles(id) on delete cascade,
  role user_role not null,
  status verification_status not null default 'verified',   -- 'owner' is auto-verified; others start 'pending'
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  licence_number text check (char_length(licence_number) between 3 and 40),   -- BVC, NID or trade licence
  review_note text,                  -- reason given by the admin, shown in the notice
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- Rescuer availability & area (RSC-9, P1)
create table rescuer_profiles (
  user_id uuid primary key references profiles(id) on delete cascade,
  base_location geography(Point, 4326),
  district_id smallint references districts(id),
  radius_km numeric(4,1) not null default 5 check (radius_km between 0.5 and 100),
  species species_type[] not null default '{dog,cat}' check (cardinality(species) > 0),
  is_available boolean not null default true,
  updated_at timestamptz not null default now()
);

create index rescuer_profiles_location_gix on rescuer_profiles using gist (base_location);
```

### 4.3 Pets

```sql
create table breeds (
  id serial primary key,
  species species_type not null,
  name_bn text,
  name_en text not null
);

create table pets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,  -- current owner or custodian (rescuer / shelter staff)
  shelter_id uuid,                   -- FK to providers(id), added in §4.10; set while a shelter holds the animal
  name text not null,
  species species_type not null,
  breed_id integer references breeds(id),
  breed_other text,
  gender pet_gender not null default 'unknown',
  date_of_birth date,
  weight_kg numeric(5,2),
  color text,
  photo_url text,
  microchip_no text,
  is_neutered boolean,
  allergies text,
  public_qr_slug text unique,        -- for lost-pet QR ID card
  rescue_case_id uuid,               -- FK to rescue_cases(id), added in §4.10; same profile for life (PET-5)
  deleted_at timestamptz,            -- set when the owner deletes the pet; only they can still read it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table pet_weights (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  weight_kg numeric(5,2) not null,
  measured_on date not null default current_date
);

-- Ownership history; written by complete_adoption_handover() and rescue intake
create table pet_ownership_history (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  from_user_id uuid references profiles(id),
  to_user_id uuid not null references profiles(id),
  reason text not null check (reason in ('registered', 'rescue_intake', 'adoption', 'admin_transfer')),
  created_at timestamptz not null default now()
);
```

### 4.4 Providers, Clinics & Map Data

`providers` = any business (clinic, groomer, shop…). Each has one or more `provider_locations` (branches) that appear on the map.

An account has at most one shelter that is not rejected. The trigger `trg_one_shelter_per_owner` refuses another with `shelter_already_registered`.

```sql
create table providers (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references profiles(id),
  type provider_type not null,
  name_bn text,
  name_en text,
  description_bn text,
  description_en text,
  logo_url text,
  phone text not null,
  whatsapp text,
  email text,
  website text,
  trade_license_no text,
  is_government boolean not null default false,
  verification verification_status not null default 'draft',
  verified_at timestamptz,
  rating_avg numeric(2,1) not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (name_bn is not null or name_en is not null)
);

create table provider_locations (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references providers(id) on delete cascade,
  name_bn text,                      -- branch name, optional
  name_en text,
  address_bn text,
  address_en text,
  upazila_id integer references upazilas(id),
  location geography(Point, 4326) not null,
  phone text,
  is_24h boolean not null default false,
  has_emergency boolean not null default false,
  offers_home_visit boolean not null default false,
  home_visit_radius_km numeric(4,1),
  species_treated species_type[] not null default '{dog,cat}',
  photos text[] not null default '{}',
  cancel_cutoff_hours smallint not null default 2,   -- owners can cancel/reschedule until this many hours before (APT-3)
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index provider_locations_location_gix on provider_locations using gist (location);
create index provider_locations_upazila_idx  on provider_locations (upazila_id);

create table location_hours (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references provider_locations(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),  -- 0 = Sunday
  open_time time not null,
  close_time time not null,          -- if close < open, closes after midnight
  unique (location_id, weekday, open_time)
);

create table vets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references profiles(id),
  full_name_bn text,
  full_name_en text not null,
  bvc_reg_no text unique,            -- Bangladesh Veterinary Council registration
  degrees text,                      -- DVM, MS ...
  specialization text,
  experience_years smallint,
  photo_url text,
  consultation_fee numeric(10,2),
  online_consult boolean not null default false,
  verification verification_status not null default 'draft',
  created_at timestamptz not null default now()
);

create table location_vets (
  location_id uuid references provider_locations(id) on delete cascade,
  vet_id uuid references vets(id) on delete cascade,
  primary key (location_id, vet_id)
);

create table provider_documents (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid references providers(id) on delete cascade,
  vet_id uuid references vets(id) on delete cascade,
  doc_type text not null,            -- bvc_certificate, trade_license, nid
  file_path text not null,           -- private bucket
  status verification_status not null default 'pending',
  reviewed_by uuid references profiles(id),
  review_note text,
  created_at timestamptz not null default now()
);

create table clinic_suggestions (
  id uuid primary key default gen_random_uuid(),
  suggested_by uuid references profiles(id),
  name text not null,
  phone text,
  address text,
  location geography(Point, 4326),
  status verification_status not null default 'pending',
  created_at timestamptz not null default now()
);
```

### 4.5 Services Catalog

```sql
create table service_categories (
  id smallserial primary key,
  slug text unique not null,         -- vet, vaccination, grooming, shop, boarding ...
  name_bn text not null,
  name_en text not null,
  icon text,
  sort_order smallint not null default 0
);

create table services (
  id serial primary key,
  category_id smallint not null references service_categories(id),
  slug text unique not null,         -- clinic_visit, home_visit, online_consult, rabies_vaccine, bath_groom ...
  name_bn text not null,
  name_en text not null,
  description_bn text,
  description_en text,
  booking_type booking_type not null,
  is_active boolean not null default true
);

create table provider_services (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references provider_locations(id) on delete cascade,
  service_id integer not null references services(id),
  price numeric(10,2),
  price_max numeric(10,2),           -- for ranges
  duration_min smallint,
  species species_type[],
  is_active boolean not null default true,
  unique (location_id, service_id)
);
```

### 4.6 Scheduling & Bookings

```sql
create table availability_rules (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references provider_locations(id) on delete cascade,
  vet_id uuid references vets(id),
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  mode schedule_mode not null default 'slot',
  slot_minutes smallint not null default 20,        -- mode = 'slot'
  capacity smallint not null default 1,             -- mode = 'slot'
  max_serials smallint,                             -- mode = 'serial': serial numbers 1..max_serials per session
  check (mode = 'slot' or max_serials is not null)
);

-- Holidays / days off (APT-6)
create table availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references provider_locations(id) on delete cascade,
  vet_id uuid references vets(id),
  date date not null,
  is_closed boolean not null default true,
  note text
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,         -- PRN-24K7Q9 (shown to users)
  owner_id uuid not null references profiles(id),
  pet_id uuid references pets(id),
  location_id uuid not null references provider_locations(id),
  vet_id uuid references vets(id),
  provider_service_id uuid not null references provider_services(id),
  type booking_type not null,
  status booking_status not null default 'pending',
  starts_at timestamptz,             -- slot start, or session start for serial bookings
  ends_at timestamptz,
  serial_no smallint,                -- সিরিয়াল number when type = 'serial'
  address_id uuid references addresses(id),       -- home visit
  problem_note text,
  attachments text[] not null default '{}',
  price numeric(10,2),
  payment_method payment_method not null default 'cash',
  payment_status payment_status not null default 'pending',
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bookings_owner_idx    on bookings (owner_id, starts_at desc);
create index bookings_location_idx on bookings (location_id, starts_at);
create unique index bookings_no_double_slot
  on bookings (vet_id, starts_at)
  where status in ('pending', 'confirmed') and vet_id is not null and serial_no is null;
create unique index bookings_no_double_serial
  on bookings (location_id, vet_id, starts_at, serial_no)
  where status in ('pending', 'confirmed') and serial_no is not null;
```

### 4.7 Health Records

```sql
create table vaccine_templates (
  id serial primary key,
  species species_type not null,
  name_bn text not null,
  name_en text not null,             -- Rabies, DHPP, FVRCP ...
  first_dose_age_weeks smallint not null,
  repeat_every_days integer,         -- null = once
  doses smallint not null default 1
);

create table vaccinations (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  template_id integer references vaccine_templates(id),
  name text not null,
  due_date date,
  given_date date,
  given_by_vet_id uuid references vets(id),
  batch_no text,
  booking_id uuid references bookings(id),
  certificate_path text,
  created_at timestamptz not null default now()
);

-- Written only by vets (HLT-3, HLT-7); owners can read
create table medical_records (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  booking_id uuid references bookings(id),
  consultation_id uuid references online_consultations(id) on delete set null, -- written during this online call
  rescue_case_id uuid,               -- FK to rescue_cases(id), added in §4.10; treatment during a rescue
  vet_id uuid not null references vets(id),
  visit_date date not null default current_date,
  findings text,                     -- visit note: what the vet found
  diagnosis text,
  treatment text,                    -- visit note: what treatment was given
  notes text,
  attachments text[] not null default '{}',     -- private storage paths
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

-- Owner-uploaded old reports / lab results, shown as "Uploaded by owner", never mixed with vet records
create table pet_documents (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  uploaded_by uuid not null references profiles(id),
  title text,
  file_path text not null,           -- private `medical` bucket
  document_date date,
  created_at timestamptz not null default now()
);

create table prescriptions (
  id uuid primary key default gen_random_uuid(),
  medical_record_id uuid not null references medical_records(id) on delete cascade,
  medicine text not null,
  dosage text,
  frequency text,
  duration_days smallint,
  instructions text
);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  type reminder_type not null,
  title text not null,
  remind_at timestamptz not null,
  repeat_days integer,
  vaccination_id uuid references vaccinations(id) on delete cascade,
  is_done boolean not null default false,
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index reminders_due_idx on reminders (remind_at) where is_done = false;
```

### 4.8 Shop & Orders (Phase 2)

```sql
create table products (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references providers(id) on delete cascade,
  name_bn text, name_en text,
  description_bn text, description_en text,
  category text not null,            -- food, medicine, accessories, toys
  species species_type[],
  price numeric(10,2) not null,
  sale_price numeric(10,2),
  stock integer not null default 0,
  images text[] not null default '{}',
  requires_prescription boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner_id uuid references profiles(id), -- null for a guest order, which is cash only
  provider_id uuid not null references providers(id),
  address_id uuid not null references addresses(id),
  status order_status not null default 'placed',
  subtotal numeric(10,2) not null,
  delivery_fee numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  payment_method payment_method not null default 'cash',
  payment_status payment_status not null default 'pending',
  advance_amount numeric(10,2) not null default 0, -- set by trigger: the delivery fee (60) in Dhaka, half of the total elsewhere
  advance_paid_at timestamptz,                     -- set when the gateway confirms it; no order is approved before
  guest_email text,                                -- where the receipt goes; not verified
  approved_at timestamptz,                         -- set by approve_shop_order
  receipt_sent_at timestamptz,                     -- set by the web server after the receipt was emailed
  created_at timestamptz not null default now()
);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null
);
```

### 4.9 Payments

```sql
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id),
  order_id uuid references orders(id),
  user_id uuid references profiles(id), -- null for a guest's advance
  purpose text not null default 'full', -- full, advance
  amount numeric(10,2) not null,
  method payment_method not null,
  status payment_status not null default 'pending',
  gateway text,                      -- sslcommerz, bkash
  gateway_tran_id text unique,
  gateway_val_id text,
  raw_response jsonb,
  created_at timestamptz not null default now(),
  check (booking_id is not null or order_id is not null)
);
```

### 4.10 Rescue & Adoption

```sql
-- ---------- Rescue (RSC-*) ----------
create table animal_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id),
  kind animal_report_kind not null,
  pet_id uuid references pets(id),                   -- kind = 'lost': the owner's own pet profile
  species species_type not null default 'other',
  urgency urgency_level not null,
  last_seen_at timestamptz,                          -- lost / found
  contact_phone text,                                -- lost / found; never public, shared with a responder only by the reporter
  description text,
  photos text[] not null default '{}',               -- private `rescue-media` bucket, EXIF stripped
  location geography(Point, 4326) not null,          -- exact; never public
  area_text text,                                    -- "মিরপুর ১০, গোল চত্বরের পাশে"
  upazila_id integer references upazilas(id),
  district_id smallint references districts(id),
  status rescue_status not null default 'submitted',
  duplicate_of uuid references animal_reports(id),   -- RSC-8 merge
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- urgency enum order is low < … < critical, so "desc" puts urgent reports first (RSC-2)
create index animal_reports_queue_idx    on animal_reports (status, urgency desc, created_at);
create index animal_reports_location_gix on animal_reports using gist (location);

-- Public lost & found board (RSC-10, P1): no phone number, no reporter, location snapped to a ~1 km grid.
-- Owned by the migration role, so it reads past animal_reports RLS by design.
create view lost_found_board as
select id, kind, species, description, photos, last_seen_at, created_at,
       st_snaptogrid(location::geometry, 0.01)::geography as approx_location
from animal_reports
where kind in ('lost', 'found')
  and status not in ('closed', 'rejected', 'duplicate');

grant select on lost_found_board to anon, authenticated;

create table rescue_cases (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references animal_reports(id),
  status rescue_status not null default 'under_review',
  shelter_id uuid references providers(id),          -- reviewing / receiving shelter
  assigned_rescuer_id uuid references profiles(id),  -- set when an assignment is accepted
  pet_id uuid references pets(id),                   -- profile created for the animal (PET-5)
  outcome rescue_outcome,
  outcome_note text,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'closed' or outcome is not null)  -- RSC-7
);

create table rescue_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references rescue_cases(id) on delete cascade,
  rescuer_id uuid not null references profiles(id),
  assigned_by uuid not null references profiles(id),
  status assignment_status not null default 'offered',
  decline_reason text,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

-- one rescuer per case at a time (RSC-3)
create unique index rescue_assignments_one_active
  on rescue_assignments (case_id) where status in ('offered', 'accepted');

create table rescue_case_updates (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references rescue_cases(id) on delete cascade,
  author_id uuid not null references profiles(id),
  status rescue_status,                              -- set when the update changes the status
  note text,
  photos text[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table pets
  add constraint pets_shelter_fk     foreign key (shelter_id)     references providers(id),
  add constraint pets_rescue_case_fk foreign key (rescue_case_id) references rescue_cases(id);
alter table medical_records
  add constraint medical_records_rescue_case_fk foreign key (rescue_case_id) references rescue_cases(id);

-- ---------- Adoption (ADP-*) ----------
create table adoption_listings (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id),          -- created from the pet profile (ADP-2)
  posted_by uuid not null references profiles(id),   -- verified shelter staff or approved adoption_lister
  shelter_id uuid references providers(id),
  species species_type not null,                     -- copied from the pet for public filters (ADP-1)
  age_months smallint,
  gender pet_gender,
  title_bn text, title_en text,
  description_bn text, description_en text,
  photos text[] not null default '{}',               -- public `adoption-media` bucket, EXIF stripped
  is_vaccinated boolean,
  is_neutered boolean,
  district_id smallint not null references districts(id),
  upazila_id integer references upazilas(id),        -- area only, never an exact location
  status adoption_listing_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index adoption_listings_browse_idx on adoption_listings (status, species, district_id);
create unique index adoption_listings_one_open_per_pet
  on adoption_listings (pet_id) where status in ('draft', 'available', 'reserved');

create table adoption_applications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references adoption_listings(id) on delete cascade,
  applicant_id uuid not null references profiles(id),
  home_type home_type not null,
  has_other_pets boolean,
  experience text,                   -- previous experience with pets
  reason text not null,              -- why they want to adopt
  status adoption_application_status not null default 'submitted',
  reviewed_by uuid references profiles(id),          -- always a human (ADP-5)
  reviewed_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, applicant_id)
);

create table adoption_handovers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null unique references adoption_listings(id),          -- one handover per listing (ADP-6)
  application_id uuid not null unique references adoption_applications(id),
  pet_id uuid not null references pets(id),
  from_user_id uuid not null references profiles(id),
  to_user_id uuid not null references profiles(id),
  giver_confirmed_at timestamptz,
  adopter_confirmed_at timestamptz,
  completed_at timestamptz,          -- set by complete_adoption_handover() once both have confirmed
  created_at timestamptz not null default now()
);

create table adoption_favorites (    -- ADP-7
  user_id uuid not null references profiles(id) on delete cascade,
  listing_id uuid not null references adoption_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create table adoption_followups (    -- ADP-9
  id uuid primary key default gen_random_uuid(),
  handover_id uuid not null references adoption_handovers(id) on delete cascade,
  due_on date not null,
  sent_at timestamptz,
  answered_at timestamptz,
  wellbeing text check (wellbeing in ('good', 'okay', 'needs_help')),
  note text,
  photos text[] not null default '{}'
);
```

### 4.11 Reviews, Moderation & Community

```sql
create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid unique not null references bookings(id),
  author_id uuid not null references profiles(id),
  provider_id uuid not null references providers(id),
  vet_id uuid references vets(id),
  rating smallint not null check (rating between 1 and 5),
  comment text,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- One report flow for fake listings, fake rescue reports, abusive reviews, wrong clinic info (ADP-8, REV-2)
create table content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id),
  target_type report_target not null,
  target_id uuid not null,
  reason text not null,              -- fake, scam, abusive, wrong_info, other
  details text,
  status moderation_status not null default 'open',
  handled_by uuid references profiles(id),
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

create table articles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title_bn text, title_en text,
  body_bn text, body_en text,
  cover_url text,
  species species_type[],
  published_at timestamptz,
  author_id uuid references profiles(id)
);
```

### 4.12 Notifications & Config

```sql
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title_bn text, title_en text,
  body_bn text, body_en text,
  data jsonb,                        -- deep link: { "screen": "booking", "id": "..." }
  channel text not null default 'push',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Written by triggers: role and provider reviews, a business waiting for review (to the admins), booking confirmed, booking cancelled by the provider.
-- send_booking_reminders() adds the 24 h and 1 h appointment reminders (service role only).

-- Push to browsers and phones. A trigger on notifications fills push_queue; the send-push function empties it.
create table push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  endpoint text not null unique,     -- a browser's push service, or an Expo token for a phone
  p256dh text,                       -- browsers only; null for a phone
  auth_key text,                     -- the same
  created_at timestamptz not null default now()
);

create table push_settings (         -- no row means everything is on
  user_id uuid primary key references profiles(id) on delete cascade,
  reminders boolean not null default true,
  nearby boolean not null default true,
  announcements boolean not null default true
);

create table push_queue (            -- server only
  notification_id uuid references notifications(id) on delete cascade,
  device_id uuid references push_devices(id) on delete cascade,
  attempts smallint not null default 0,
  next_try_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (notification_id, device_id)
);

create table app_config (
  key text primary key,              -- emergency_hotlines, min_app_version, rescue_escalation_minutes ...
  value jsonb not null
);
```

### 4.13 AI Assistant & Calls (P1)

```sql
create table ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  pet_id uuid references pets(id) on delete set null,
  share_pet_context boolean not null default false,  -- AI-3: pet age/species used only with consent
  locale app_locale not null default 'bn',
  created_at timestamptz not null default now()
);

create table ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool')),
  content text not null,
  is_voice boolean not null default false,           -- AI-6
  emergency_flag boolean not null default false,     -- AI-2
  handoff_flag boolean not null default false,       -- AI-5
  proposed_booking jsonb,            -- AI-4: shown to the user; a booking is created only after an explicit "হ্যাঁ"
  created_at timestamptz not null default now()
);
-- Kept until the person deletes the chat. Photos, clinics and bookings are not stored

create table ai_call_line (           -- who is in an AI voice call (5 places) or waiting for one
  user_id uuid primary key references profiles(id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  held_until timestamptz not null,    -- the place is lost after this
  is_calling boolean not null default false
);

create table call_sessions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id),
  caller_id uuid not null references profiles(id),
  callee_id uuid not null references profiles(id),
  kind call_kind not null,
  status call_status not null default 'ringing',
  room_name text unique,             -- audio/video provider room
  started_at timestamptz,
  ended_at timestamptz,
  recording_enabled boolean not null default false,  -- CALL-4: off by default
  caller_recording_consent boolean not null default false,
  callee_recording_consent boolean not null default false,
  recording_path text,               -- private `call-recordings` bucket
  created_at timestamptz not null default now(),
  check (not recording_enabled or (caller_recording_consent and callee_recording_consent))
);
```

### 4.14 Audit Log (ADM-4, P1)

```sql
create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id),
  action text not null,              -- insert, update, delete, verify, remove_listing, handover ...
  table_name text not null,
  record_id uuid,
  old_data jsonb,                    -- phone numbers, addresses and medical text are redacted
  new_data jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_record_idx on audit_logs (table_name, record_id, created_at desc);
```
Written only by the `audit_row_change()` trigger (security definer) on `user_roles`, `providers`, `vets`, `provider_documents`, `adoption_listings`, `adoption_applications`, `adoption_handovers`, `animal_reports`, `rescue_cases`, `content_reports`. Append-only: no update/delete policies.

---

## 5. Functions & RPC

### 5.1 Is a location open now?

```sql
create or replace function is_location_open(p_location_id uuid, p_at timestamptz default now())
returns boolean
language sql stable as $$
  with t as (
    select (p_at at time zone 'Asia/Dhaka') as local_ts
  )
  select exists (
    select 1
    from provider_locations pl, t
    where pl.id = p_location_id and pl.is_24h
  ) or exists (
    select 1
    from location_hours h, t
    where h.location_id = p_location_id
      and (
        -- same-day window
        (h.close_time > h.open_time
          and h.weekday = extract(dow from t.local_ts)
          and t.local_ts::time >= h.open_time
          and t.local_ts::time <  h.close_time)
        -- window that passes midnight: evening part
        or (h.close_time <= h.open_time
          and h.weekday = extract(dow from t.local_ts)
          and t.local_ts::time >= h.open_time)
        -- window that passes midnight: after-midnight part (started yesterday)
        or (h.close_time <= h.open_time
          and h.weekday = (extract(dow from t.local_ts)::int + 6) % 7
          and t.local_ts::time < h.close_time)
      )
  );
$$;
```

### 5.2 ⭐ Nearest clinics

```sql
create or replace function nearby_clinics(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default 5000,
  p_open_now boolean default false,
  p_emergency boolean default false,
  p_home_visit boolean default false,
  p_species species_type default null,
  p_service text default null,       -- services.slug
  p_max_fee numeric default null,    -- fee filter: cheapest active service at or below this
  p_types provider_type[] default array['vet_clinic','pet_hospital','govt_vet_hospital','freelance_vet']::provider_type[],
  p_limit integer default 50
)
returns table (
  location_id uuid,
  provider_id uuid,
  name_bn text,
  name_en text,
  address_bn text,
  address_en text,
  phone text,
  type provider_type,
  is_government boolean,
  is_24h boolean,
  has_emergency boolean,
  offers_home_visit boolean,
  is_open_now boolean,
  rating_avg numeric,
  rating_count integer,
  fee_from numeric,
  lat double precision,
  lng double precision,
  distance_m double precision
)
language sql stable as $$
  with origin as (
    select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g
  )
  select
    pl.id,
    p.id,
    coalesce(pl.name_bn, p.name_bn),
    coalesce(pl.name_en, p.name_en),
    pl.address_bn,
    pl.address_en,
    coalesce(pl.phone, p.phone),
    p.type,
    p.is_government,
    pl.is_24h,
    pl.has_emergency,
    pl.offers_home_visit,
    is_location_open(pl.id) as is_open_now,
    p.rating_avg,
    p.rating_count,
    (select min(ps.price) from provider_services ps
      where ps.location_id = pl.id and ps.is_active) as fee_from,
    st_y(pl.location::geometry),
    st_x(pl.location::geometry),
    st_distance(pl.location, o.g) as distance_m
  from provider_locations pl
  join providers p on p.id = pl.provider_id
  cross join origin o
  where pl.is_active
    and p.verification = 'verified'
    and p.type = any (p_types)
    and st_dwithin(pl.location, o.g, p_radius_m)
    and (not p_emergency  or pl.has_emergency or pl.is_24h)
    and (not p_home_visit or pl.offers_home_visit)
    and (p_species is null or p_species = any (pl.species_treated))
    and (not p_open_now   or is_location_open(pl.id))
    and (p_service is null or exists (
          select 1 from provider_services ps
          join services s on s.id = ps.service_id
          where ps.location_id = pl.id and ps.is_active and s.slug = p_service))
    and (p_max_fee is null or exists (
          select 1 from provider_services ps
          where ps.location_id = pl.id and ps.is_active and ps.price <= p_max_fee))
  order by pl.location <-> o.g
  limit p_limit;
$$;

grant execute on function nearby_clinics to anon, authenticated;
```

Pass a different `p_types` array to reuse it for groomers, pet shops, boarding and shelters (map layers).

### 5.3 Other RPCs

| Function | Purpose |
|---|---|
| `available_slots(location_id, vet_id, date)` | Generates free slots (mode `slot`) or remaining serial numbers (mode `serial`) from `availability_rules` minus holidays and existing bookings |
| `create_booking(...)` | Validates slot, or takes the next free serial number atomically; inserts booking with generated `code`; raises if double-booked |
| `cancel_booking(booking_id, reason)` / `reschedule_booking(...)` | Owner allowed only until `provider_locations.cancel_cutoff_hours` before start |
| `generate_vaccine_schedule(pet_id)` | Trigger after pet insert — creates `vaccinations` + `reminders` from templates |
| `refresh_provider_rating(provider_id)` | Trigger after review insert/update |
| `has_role(role)` | `select exists (select 1 from user_roles where user_id = auth.uid() and role = $1 and status = 'verified')` |
| `reapply_for_role(role, licence_number)` | Sets the caller's own rejected role back to `pending`; never a suspended or admin role |
| `record_has_medicines(record_id)` | True once a prescription is issued; the policies use it to lock the record |
| `is_admin()` | True for a verified `admin` or `superadmin` whose account is active |
| `is_superadmin()` | True for a verified `superadmin` whose account is active |
| `change_admin_role(user_id, role, action, reason)` | Super admin only: gives or removes `admin` / `superadmin`; never their own, never the last super admin |
| `set_admin_account_status(user_id, status, reason)` | Super admin only: suspends or restores an admin's account |
| `get_superadmin_overview()` | Super admin only: users by role, bookings, orders and confirmed revenue |
| `sync_vet_profile()` | Trigger on `user_roles`: an approved vet gets a `vets` row with their name and BVC number; any other status hides it. Refuses a number that another vet holds (`vet_number_taken`) |
| `save_my_vet_profile(...)` | A verified vet edits their own degrees, fee, photo and online visits. The BVC number and an existing name stay with admins |
| `get_my_service_jobs()` | A sitter's or trainer's own bookings. The owner's phone is included only while a job is accepted or running |
| `update_service_job(kind, booking_id, status)` | The verified sitter or trainer of a booking: accept, decline, start (from its day on), finish. The owner is notified |
| `cancel_online_consultation(consultation_id)` | Owner: before the vet accepts any time, afterwards until the call time. A paid one also becomes a refund request |
| `save_online_hours(hours)` | A verified vet replaces their own weekly online hours. A day that is not listed is closed |
| `online_consult_slots(vet_id, from, days)` | A vet's online times and whether each is free. Empty on a day off. `create_online_consultation` accepts only a free one (`consult_time_unavailable`) |
| `decline_consultation(consultation_id)` | The vet turns down a paid request, which frees its time. The fee becomes a refund request |
| `mark_consult_owner_absent(consultation_id)` | The vet closes a confirmed call from 15 minutes after its time, if the owner never joined. It becomes `cancelled` with `owner_absent_at`. A paid fee becomes a refund request for an admin |
| `protect_admin_roles()`, `protect_admin_accounts()` | Triggers on `user_roles` and `profiles` that refuse admin changes from anyone but a super admin, including the service key. See [superadmin-setup.md](superadmin-setup.md) |
| `audit_admin_change()` | Trigger that logs the columns an admin changes on settings, payouts, refunds, content reports and account status |
| `review_animal_report(report_id, accept, shelter_id)` | Reviewer (admin / verified shelter) accepts → creates `rescue_cases`, or rejects / marks duplicate |
| `assign_rescuer(case_id, rescuer_id)` / `respond_to_assignment(assignment_id, accept, reason)` | Offer a case to one rescuer; on accept sets `assigned_rescuer_id` and status `rescue_in_progress` |
| `my_rescue_offer_previews()` | What a rescuer may know before accepting: animal, urgency, photos and a ~1 km area; no phone, reporter or exact place |
| `close_rescue_case(case_id, outcome, note)` | Requires an outcome; optionally creates/links the animal's `pets` profile (custodian = rescuer or shelter) |
| `my_report_status(report_id)` | Reporter-only; returns just the simplified status (জমা · দেখা হচ্ছে · উদ্ধার চলছে · শেষ), no notes or other people's data |
| `create_guest_order_with_email(...)` | Used by `POST /api/shop/guest-order`, which drops the advance when the server takes no online payment, so the order goes to the shop at once. `POST /api/shop/track` finds an order again. Service key only, with an email address: an order without an account. At most 10 of one product and 5 orders waiting per mobile number. Calls `create_guest_shop_order`, which nobody else may run |
| `init_order_advance_payment(order_id, method)`, `init_guest_order_advance_payment(order_id, client_ref, method)` | Starts the payment of a shop order's advance, for its owner or (service key only) for a guest. `verify_and_complete_payment` then records it and the order waits for an admin; the rest is cash |
| `approve_shop_order(order_id)` | The active owner of the shop only: a paid order goes from placed to confirmed. A shop cannot write that status itself, and an admin cannot approve. `trg_notify_order_progress` tells the shop when an order is ready, and the buyer when it is approved |
| `cancel_unpaid_shop_orders()` | pg_cron, every 10 minutes: cancels orders whose advance did not arrive within an hour and returns the stock |
| `release_cash_orders()` | pg_cron, every minute: a signed-in buyer's cash order whose advance payment was never started after two minutes loses its advance, so the shop is told and can approve it |
| `get_shop_overview(provider_id)` | New orders, products low on stock and this month's earnings for the shop's dashboard; runs as the caller |
| `merge_animal_reports(duplicate_id, original_id)` | RSC-8 (P1) |
| `nearby_rescuers(lat, lng, radius_m)` | RSC-9 (P1): available verified rescuers whose area covers the point; returns ids and distance only |
| `decide_adoption_application(application_id, approve, note)` | Human reviewer only (listing owner / shelter staff / admin); never callable by the AI service |
| `confirm_handover(handover_id)` | Called by giver or adopter; when both have confirmed, `complete_adoption_handover()` transfers `pets.owner_id`, clears `shelter_id`, writes `pet_ownership_history`, sets the listing `adopted` and schedules `adoption_followups` |
| `audit_row_change()` | Trigger function writing `audit_logs` (ADM-4) |

### 5.4 Booking RPC Signatures & Route Contracts (Tain — Contracts 6 & 7)

#### 1. `available_slots(p_location_id uuid, p_vet_id uuid, p_date date)`
Returns available time slots (when `schedule_mode = 'slot'`) or session serials (when `schedule_mode = 'serial'`) for a given date and provider location.
- **Input Parameters:**
  - `p_location_id uuid not null`: Provider location ID
  - `p_vet_id uuid`: Specific vet ID (or null for any available vet)
  - `p_date date not null`: Query date (`YYYY-MM-DD`)
- **Returns:** `jsonb`
  - `mode`: `'slot' | 'serial'`
  - `date`: string (`YYYY-MM-DD`)
  - `locationId`: uuid
  - `vetId`: uuid (nullable)
  - `slots`: array of `{ startsAt: timestamptz, endsAt: timestamptz, isAvailable: boolean, capacity: int, remainingCapacity: int }`
  - `serials`: array of `{ serialNo: int, sessionStart: timestamptz, sessionEnd: timestamptz, isAvailable: boolean }`
  - `nextAvailableSerial`: int (nullable)
- **Rules:**
  1. Checks `availability_exceptions` where `location_id = p_location_id` and `date = p_date` and `is_closed = true`. Returns closed session if exception exists.
  2. Reads `availability_rules` for weekday `extract(dow from p_date)`.
  3. Deducts existing bookings with status in `('pending', 'confirmed')`.

#### 2. `create_booking(...)`
Creates a booking atomically with double-booking prevention and short code generation.
- **Input Parameters:**
  - `p_pet_id uuid`: Target pet (nullable for general advice or first checkup)
  - `p_location_id uuid not null`: Provider location
  - `p_vet_id uuid`: Assigned vet (nullable if clinic auto-assigns)
  - `p_provider_service_id uuid not null`: Selected provider service
  - `p_type booking_type not null`: `'slot' | 'serial' | 'home_visit' | 'online'`
  - `p_starts_at timestamptz`: Start timestamp for slot / session start for serial
  - `p_ends_at timestamptz`: End timestamp (calculated from service duration)
  - `p_serial_no smallint`: Serial number (if type = 'serial')
  - `p_address_id uuid`: Delivery / visit address (for home visits)
  - `p_problem_note text`: Problem description
  - `p_attachments text[]`: Uploaded photo paths (stripped of EXIF)
  - `p_payment_method payment_method`: `'cash' | 'bkash' | 'nagad' | 'rocket' | 'card'`
- **Returns:** `jsonb` (`{ "bookingId": uuid, "code": text, "status": "pending", "serialNo": int, "startsAt": timestamptz }`)
- **Concurrency & Invariants:**
  - Locks rule row (`select ... for update`) to serialize concurrent allocations.
  - Automatically generates short alphanumeric booking code: `PRN-` + 6 uppercase characters (e.g. `PRN-24K7Q9`).
  - Partial unique indexes `bookings_no_double_slot` and `bookings_no_double_serial` guarantee no double booking.

#### 3. `cancel_booking(p_booking_id uuid, p_reason text)`
- **Input Parameters:** `p_booking_id uuid not null`, `p_reason text not null`
- **Validation:** Allowed only if `now() <= starts_at - (provider_locations.cancel_cutoff_hours * interval '1 hour')`.
- **Status Change:** Updates `status` to `'cancelled_by_owner'`.

#### 4. `reschedule_booking(p_booking_id uuid, p_starts_at timestamptz, p_ends_at timestamptz, p_serial_no smallint, p_reason text)`
- **Validation:** Allowed only before `cancel_cutoff_hours`; checks target slot/serial availability.
- **Status Change:** Updates `starts_at`, `ends_at`, `serial_no`, and sets `status = 'pending'`.

#### 5. Route Contract (Integration 6: Map ↔ Booking)
- **Route:** `/book` (web: `/app/[locale]/book`, mobile: `/book`)
- **Query parameters:** `?locationId=<uuid>&vetId=<uuid>&serviceId=<uuid>&bookingType=<type>&date=<YYYY-MM-DD>`
- Handled by Zimia (MAP-6 "বুক করুন" button) and Tain (APT-1 booking screen).

### 5.5 Pet & Health Functions (Zihad — DB-3)

#### 1. `register_pet_ownership(p_pet_id uuid)`
- **Purpose:** Initializes ownership history when a pet profile is first created.
- **Access:** Security definer; callable by authenticated users.
- **Logic:** Looks up `owner_id` on `pets` and records an initial row in `pet_ownership_history` with `reason = 'registered'`.

#### 2. `generate_vaccine_schedule(p_pet_id uuid, p_template_id integer)`
- **Purpose:** Generates upcoming vaccination due dates from a species vaccine template.
- **Access:** Security definer; callable by authenticated users.
- **Logic:** Computes the first due date from `coalesce(pets.date_of_birth, current_date) + (first_dose_age_weeks * 7)` and loops over the template dose count, populating `vaccinations` with scheduled dates.

### 5.6 Rescue RPC Signatures & Contracts (Brehat — Contract 9)

#### 1. `review_animal_report(p_report_id uuid, p_accept boolean, p_shelter_id uuid default null)`
Reviewer (admin or verified shelter staff) accepts or rejects a submitted report.
- **Parameters:**
  - `p_report_id uuid not null`: Report identifier.
  - `p_accept boolean not null`: True to accept and open a rescue case; false to reject.
  - `p_shelter_id uuid`: Optional reviewing shelter ID.
- **Returns:** `uuid` (the new `rescue_cases.id` if accepted, or null if rejected).
- **Invariants:**
  - Only users with role `admin` or verified role `shelter` may execute.
  - On accept, transitions `animal_reports.status` to `'under_review'` and creates `rescue_cases` row.
  - Appends an audit note in `rescue_case_updates`.

#### 2. `assign_rescuer(p_case_id uuid, p_rescuer_id uuid)`
Offers a rescue case to one verified rescuer.
- **Parameters:**
  - `p_case_id uuid not null`: Rescue case identifier.
  - `p_rescuer_id uuid not null`: Target verified rescuer profile ID.
- **Returns:** `uuid` (`rescue_assignments.id`).
- **Invariants:**
  - Case must not be closed, rejected, or duplicate.
  - Target user must have a verified `rescuer` role.
  - Any prior `offered` assignment for this case is withdrawn.
  - Updates case status to `'assigned'`.

#### 3. `respond_to_assignment(p_assignment_id uuid, p_accept boolean, p_decline_reason text default null)`
Rescuer responds to an offered assignment.
- **Parameters:**
  - `p_assignment_id uuid not null`: Assignment identifier.
  - `p_accept boolean not null`: True to accept assignment; false to decline.
  - `p_decline_reason text`: Reason if declining.
- **Returns:** `boolean`.
- **Invariants:**
  - Only the assigned rescuer (or admin) can respond, and only while the case is open.
  - Accepting needs a verified `rescuer` role; declining does not.
  - On accept, marks assignment `'accepted'`, case status `'rescue_in_progress'`, and sets `assigned_rescuer_id`.
  - On decline, marks assignment `'declined'` and reverts case status to `'under_review'`.

#### 4. `close_rescue_case(p_case_id uuid, p_outcome rescue_outcome, p_note text default null, p_pet_id uuid default null)`
Concludes an active rescue case with a required outcome.
- **Parameters:**
  - `p_case_id uuid not null`: Rescue case identifier.
  - `p_outcome rescue_outcome not null`: Outcome enum (`treated`, `sent_to_shelter`, `adopted`, `returned_to_owner`, `released`, `died`, `not_found`, `other`).
  - `p_note text`: Closing notes.
  - `p_pet_id uuid`: Optional pet profile created for the animal (PET-5).
- **Returns:** `boolean`.
- **Invariants:**
  - Allowed only for assigned rescuer, case shelter, or admin.
  - Sets case and report status to `'closed'` and records `closed_at`.

#### 5. `my_report_status(p_report_id uuid)`
Reporter-safe query for tracking their report status without revealing rescuer personal info.
- **Parameters:** `p_report_id uuid not null`.
- **Returns:** `jsonb` with simplified bilingual labels:
  - `submitted` -> 'জমা' / 'Submitted'
  - `under_review` -> 'দেখা হচ্ছে' / 'Under Review'
  - `assigned` -> 'উদ্ধারকারী নির্ধারিত' / 'Rescuer Assigned'
  - `rescue_in_progress` -> 'উদ্ধার চলছে' / 'Rescue In Progress'
  - `closed` -> 'শেষ' / 'Closed'

### 5.7 Adoption RPC Signatures & Contracts (Brehat — Contract 11)

#### 1. `decide_adoption_application(p_application_id uuid, p_approve boolean, p_note text default null)`
Human reviewer approves or rejects an adoption application (critical path).
- **Parameters:**
  - `p_application_id uuid not null`: Application identifier.
  - `p_approve boolean not null`: True to approve application; false to reject.
  - `p_note text`: Decision note.
- **Returns:** `boolean`.
- **Invariants:**
  - **Human reviewer only**: Callable by listing poster, shelter staff, or admin. **NEVER callable by AI assistant**.
  - On approve:
    - Sets application status to `'approved'`.
    - Sets listing status to `'reserved'`.
    - Creates the single handover record in `adoption_handovers`.
    - Refused when the listing already has a handover, or is not `available` or `reserved`.
  - On reject: sets application status to `'rejected'`.

#### 2. `confirm_handover(p_handover_id uuid)`
Two-sided handover confirmation by giver and adopter.
- **Parameters:** `p_handover_id uuid not null`: Handover identifier.
- **Returns:** `boolean` (true once both parties have confirmed and handover is completed).
- **Invariants:**
  - When giver confirms, sets `giver_confirmed_at = now()`.
  - When adopter confirms, sets `adopter_confirmed_at = now()`.
  - When both confirmed:
    - Sets `completed_at = now()`.
    - Automatically transfers pet ownership: updates `pets.owner_id = handover.to_user_id` and clears `pets.shelter_id`.
    - Inserts audit log in `pet_ownership_history` with `reason = 'adoption'`.
    - Updates listing status to `'adopted'`.
    - Withdraws all other applications for this listing.
    - Automatically schedules welfare checkups in `adoption_followups` at 30, 90, and 180 days.

#### 3. `toggle_adoption_favorite(p_listing_id uuid)`
Toggles saved/favorite status of an adoption listing for the authenticated user.
- **Parameters:** `p_listing_id uuid not null`.
- **Returns:** `boolean` (true if added to favorites, false if removed).




---

## 6. Row Level Security (summary)

| Table | Select | Insert / Update / Delete |
|---|---|---|
| `profiles` | Own row; admins all | Own row |
| `user_roles` | Own rows; admins | User can request a role (`pending`; `owner` auto-verified); a rejected one is sent again with `reapply_for_role`; only admins verify; `admin` and `superadmin` change only through `change_admin_role` |
| `rescuer_profiles` | Own row; admins (others only via `nearby_rescuers`) | Own row |
| `pets`, `pet_weights`, `vaccinations`, `reminders` | Owner/custodian; vet with a booking for that pet; staff of the holding shelter | Owner; vet can add vaccinations for booked pets |
| `pet_ownership_history` | Current owner; admins | Security-definer functions only |
| `medical_records`, `prescriptions` | Owner of pet (incl. new owner after adoption); vet who created; verified vet treating the pet (`can_treat_pet`); admins | **Vets only** (with a booking for that pet or a rescue case on it) — owners cannot write. Once medicines are issued, the vet can no longer change or delete them or the record. For an online consultation, medicines can be added only while its call is on (`in_call`) |
| `products` | Everyone, when on sale in a verified shop; the shop's owner sees all of their own; admins | Shop owner; only a verified shop can put a product on sale. An ordered product can be hidden, not deleted |
| `orders`, `order_items` | Customer; owner of that shop; admins | Placed with `create_shop_order`, or `create_guest_order_with_email` without an account (verified shops only), cancelled with `cancel_shop_order`. The shop moves the status one step at a time and may mark cash as paid, nothing else |
| `online_consultations` | Pet owner; the vet it is booked with (own rows only) | Via RPCs. The owner pays the fee in advance; only then is the vet told, and only then can `accept_consultation` confirm it (`consult_not_paid`). An unpaid request keeps its time for 30 minutes, or until `online_payment_until` (set by trigger, 30 minutes after a payment starts); then `create_online_consultation` may give the time to someone else. Money that arrives for a closed request becomes a refund request. `get_provider_earnings_summary` shows the fee of an accepted one as `heldEarnings`, and it can be withdrawn once the visit is completed. The owner cancels with `cancel_online_consultation` |
| `online_consult_hours` | Everyone | The vet, through `save_online_hours` |
| `pet_documents` | Owner of pet; vet with a booking for that pet | Owner |
| `providers`, `provider_locations`, `location_hours`, `provider_services`, `vets` | Public if `verified`; owner always | Owner of provider; admins |
| `provider_documents` | Owner; admins | Owner insert; admins update status |
| `bookings` | Owner; staff of that provider; admins | Owner creates (via `create_booking`); provider updates status |
| `payments` | Owner; admins | Edge Functions only (service role) |
| `reviews` | Public (not hidden) | Author of a completed booking |
| `animal_reports` | Reporter (own row); verified shelters & admins (review queue); assigned rescuer, only after accepting. Public (anon too) sees lost/found reports only through `lost_found_board` (no phone, ~1 km area) | Any logged-in user inserts (`pet_id` only for own pets); status changes via RPCs only |
| `rescue_cases`, `rescue_assignments`, `rescue_case_updates` | Assigned rescuer, case shelter, admins — **not** the reporter (uses `my_report_status`) | Via RPCs; updates by assigned rescuer / case shelter / admins |
| `adoption_listings` | Public (anon too) when `available`/`reserved`; poster, shelter staff, admins always | Verified `shelter` staff or verified `adoption_lister`; admins can set `removed` |
| `adoption_applications` | Applicant; listing poster / shelter staff; admins | Applicant inserts / withdraws; decision via `decide_adoption_application` only |
| `adoption_handovers`, `adoption_followups` | Both parties; admins | Via RPCs only |
| `adoption_favorites` | Own | Own |
| `content_reports` | Reporter (own); admins | Any logged-in user inserts; admins update |
| `articles` | Public | Admins |
| `ai_conversations`, `ai_messages` | Own, not admins | Own |
| `ai_call_line` | Server only | Only through `take_ai_call_turn` and `leave_ai_call_line`, by the server |
| `call_sessions` | Caller and callee; admins | Only through `join_call`, `touch_call` and `leave_call`. `owner_seen_at` and `vet_seen_at` say who is in the room, `waiting_notice_at` when the other was last told; recording consent only by each participant for their own flag |
| `audit_logs` | Admins | Triggers and server only; update/delete revoked for every API role |
| `app_settings` | Signed-in users | Super admins |
| `app_config` | Signed-in users | Super admins |
| `app_release_config` | Public. Google Play, App Store and APK each have a link and a switch (`*_on`) | Super admins, through `update_app_release_config` |
| `notifications` | Own | Service role only |
| `divisions`, `districts`, `upazilas`, `services`, `service_categories`, `breeds`, `vaccine_templates` | Public | Admins |

---

## 7. Storage Buckets

| Bucket | Access | Contents |
|---|---|---|
| `avatars` | Public | User & pet photos |
| `provider-media` | Public | Clinic photos, logos, product images |
| `medical` | Private (signed URLs) | Reports, prescriptions, certificates, owner-uploaded documents |
| `documents` | Private (admin + owner; signed URLs; 5 MB; PDF or photo) | BVC certificates, trade licenses, NID, shelter registration |
| `adoption-media` | Public (EXIF stripped) | Adoption listing photos |
| `rescue-media` | Private (signed URLs; EXIF stripped) | Animal report and case photos |
| `call-recordings` | Private (both participants + admins) | Only if both consented (P2) |

---

## 8. ER Diagram (core)

```mermaid
erDiagram
  profiles ||--o{ pets : owns
  profiles ||--o{ addresses : has
  profiles ||--o{ bookings : makes
  pets ||--o{ vaccinations : has
  pets ||--o{ medical_records : has
  pets ||--o{ reminders : has
  medical_records ||--o{ prescriptions : includes
  providers ||--o{ provider_locations : has
  provider_locations ||--o{ location_hours : opens
  provider_locations ||--o{ provider_services : offers
  services ||--o{ provider_services : listed_as
  service_categories ||--o{ services : groups
  provider_locations ||--o{ location_vets : employs
  vets ||--o{ location_vets : works_at
  provider_locations ||--o{ bookings : receives
  provider_services ||--o{ bookings : for
  bookings ||--o| reviews : gets
  bookings ||--o{ payments : paid_by
  upazilas ||--o{ provider_locations : in
  districts ||--o{ upazilas : contains
  divisions ||--o{ districts : contains
  profiles ||--o{ user_roles : has
  profiles ||--o{ animal_reports : reports
  animal_reports ||--o| rescue_cases : becomes
  rescue_cases ||--o{ rescue_assignments : offered_to
  rescue_cases ||--o{ rescue_case_updates : logs
  rescue_cases ||--o| pets : creates
  pets ||--o{ adoption_listings : listed_in
  adoption_listings ||--o{ adoption_applications : receives
  adoption_listings ||--o| adoption_handovers : ends_in
  pets ||--o{ pet_ownership_history : moves
  profiles ||--o{ ai_conversations : chats
  bookings ||--o{ call_sessions : calls
```


---

## 7. Seed Data (DB-7)

_Added by zihad, Sprint S3. Migration: `20261118004700_services_seed.sql`_

### 7.1 service_categories (13 rows)

| slug | name_bn | name_en | MVP? |
|---|---|---|---|
| `vet` | পশু চিকিৎসা | Veterinary | ✅ |
| `vaccination` | টিকা | Vaccination | ✅ |
| `emergency` | জরুরি সেবা | Emergency | ✅ |
| `rescue` | উদ্ধার ও আশ্রয় | Rescue & Shelter | ✅ |
| `adoption` | দত্তক | Adoption | ✅ |
| `grooming` | গ্রুমিং | Grooming | P1 |
| `boarding` | পেট বোর্ডিং | Boarding | P1 |
| `home_visit` | হোম ভিজিট | Home Visit | P1 |
| `online_consult` | অনলাইন পরামর্শ | Online Consult | P1 |
| `pet_shop` | পেট শপ | Pet Shop | P1 |
| `training` | ট্রেনিং | Training | P1 |
| `sitting` | পেট সিটিং | Pet Sitting & Walking | P3 |
| `taxi` | পেট ট্যাক্সি | Pet Taxi | P3 |

### 7.2 services (21 rows — 9 MVP)

MVP services (`is_mvp = true`): `clinic_visit`, `vaccine_clinic`, `emergency_care`, `rescue_report`, `shelter_intake`, `adopt_pet`, `list_for_adoption`, `home_vet_visit`* (false), `online_vet_consult`* (false).

> `is_mvp` controls visibility in the services tab (SVC-1). Non-MVP services are seeded but hidden behind `is_mvp = false` until Phase 2 feature flag is on.

### 7.3 breeds (44 rows)

Covers: **dog** (15), **cat** (10), **bird** (8), **fish** (6), **other** (5). Each has `name_en` and `name_bn`. Owners may add free text via `pets.breed_other` when their breed is not in the catalog.

### 7.4 vaccine_templates (14 rows)

| species | name_en | first_dose_age_weeks | repeat_every_days | doses |
|---|---|---|---|---|
| dog | DHPP (5-in-1) | 6 | 365 | 3 |
| dog | Rabies | 12 | 365 | 1 |
| dog | Bordetella | 8 | 365 | 1 |
| dog | Leptospirosis | 12 | 365 | 2 |
| dog | Deworming | 2 | 90 | 1 |
| dog | Flea & Tick Prevention | 8 | 30 | 1 |
| cat | FVRCP (3-in-1) | 6 | 365 | 3 |
| cat | Rabies | 12 | 365 | 1 |
| cat | FeLV | 8 | 365 | 2 |
| cat | Deworming | 2 | 90 | 1 |
| bird | Annual Wellness Check | 0 | 365 | 1 |
| bird | Deworming | 4 | 180 | 1 |
| fish | Anti-parasite Treatment | 0 | 180 | 1 |
| other | Deworming | 4 | 90 | 1 |

> `repeat_every_days = null` = single-dose vaccine (none in current set). `doses` = number of doses in primary series; booster is tracked separately via `vaccinations` rows with `due_date`.
