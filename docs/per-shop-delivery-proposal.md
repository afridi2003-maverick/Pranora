# Pranora — Per-Shop Delivery Proposal (MAP P1.5 follow-up)

Status: **Proposal — not implemented.** No migration has been added. Adding one needs
explicit sign-off (project rule: *never add a migration without asking*).
Related: [schema.md](./schema.md) · [trd.md](./trd.md) · [app-flow.md](./app-flow.md)

---

## 1. Context

The P1.5 "Foodpanda-style" shop layer shows a delivery fee, ETA and open/closed state on
each shop card on the map (web `apps/web/app/[locale]/map/page.tsx`, mobile
`apps/mobile/app/(tabs)/map.tsx`). Those values are **derived**, not stored per shop:

- `packages/api/src/map/index.ts` → `deriveShopDelivery(lat, lng)` returns the area-based
  tier the checkout flow already uses — **৳60 / 1–2 days** inside the Dhaka metro
  (≤ 30 km from centre), **৳120 / 2–4 days** elsewhere.
- Checkout mirrors this: `apps/web/features/shop/CheckoutModal.tsx` splits fee by a
  `dhaka | outside` radio, and `create_shop_order` (migration
  `20261223111000_fix_shop_delivery_fee.sql`) **hard-rejects** any `delivery_fee` that is
  not exactly `60` or `120`.

This is honest and consistent for P1.5, but every shop shows the same two numbers. True
per-shop delivery (each shop sets its own fee, ETA, free-delivery threshold, and delivery
radius) needs a schema + RPC change. This document scopes that change so it can be reviewed
before any migration is written.

## 2. Goal

Let a verified shop publish its own delivery terms, surface them on the map and shop pages,
and enforce them at order time — replacing the derived area tier with real values, without
breaking existing clinic/vet behaviour.

## 3. Proposed schema change

Delivery is a property of a **branch**, so the columns belong on `public.provider_locations`
(additive, nullable, with sensible defaults so existing rows keep working). Only shop-type
providers (`pet_shop`) would populate them; clinics ignore them.

```sql
-- in a NEW migration (do not edit an existing one), e.g.
-- supabase/migrations/<ts>_shop_delivery_fields.sql

alter table public.provider_locations
  add column if not exists delivery_fee        numeric(10,2),  -- BDT; null = fall back to area tier
  add column if not exists delivery_eta_min_days smallint,     -- lower bound of the window
  add column if not exists delivery_eta_max_days smallint,     -- upper bound of the window
  add column if not exists free_delivery_over  numeric(10,2),  -- subtotal at/above which fee is waived (null = never)
  add column if not exists delivery_radius_km   numeric(4,1);  -- max distance the shop delivers (null = unrestricted)

alter table public.provider_locations
  add constraint provider_locations_delivery_eta_order
    check (
      delivery_eta_min_days is null
      or delivery_eta_max_days is null
      or delivery_eta_min_days <= delivery_eta_max_days
    );
```

Notes:
- Keep every column **nullable**; a null `delivery_fee` means "use the area tier", so the
  change is non-breaking and can be rolled out shop-by-shop.
- Money as `numeric(10,2)` and ETA as whole days match existing conventions
  (`schema.md §1`). If minute-level ETA is wanted later, add `delivery_eta_min_minutes` /
  `_max_minutes` instead — but days match how COD orders actually ship today.
- RLS already covers `provider_locations` (owner/admin write, public read of verified+active
  rows). No new policies needed; the new columns inherit them.

## 4. RPC changes

### 4.1 `nearby_clinics` (read path)
Add the five columns to the `returns table (...)` list and the `select`, reading them from
`pl.*`. This is a `create or replace function` in the same new migration — it does not edit
the original `20261118020100_map_functions.sql`. Clinics return nulls; shops return their
published values.

### 4.2 `create_shop_order` (write path)
Replace the hard-coded `if v_delivery_fee not in (60, 120)` guard with validation against the
**shop's own published terms**:

1. Load the provider's shop location row.
2. Compute the authoritative fee server-side (published `delivery_fee`, waived when subtotal
   ≥ `free_delivery_over`, falling back to the area tier when `delivery_fee` is null).
3. Reject the request if the client-sent `p_delivery_fee` does not match the computed fee
   (never trust the client's number — same principle the current guard enforces).
4. Optionally reject if the delivery address is outside `delivery_radius_km`.

This is the only part that touches money handling, so it needs the most careful review and
its own pgTAP coverage (see §6).

## 5. App changes to consume it

- `packages/validation/src/map.ts` — `shopDeliverySchema` already exists; add
  `freeDeliveryOver` and `deliveryRadiusKm` (nullable) to it.
- `packages/api/src/map/index.ts` — map the new RPC columns into `delivery`; keep
  `deriveShopDelivery` as the **fallback** when a shop has no published fee (and for demo
  mode / `SAMPLE_SHOPS`). The map cards already render `delivery`, so no UI rework is needed
  beyond optionally showing "Free delivery over ৳X".
- `apps/web/features/shop/CheckoutModal.tsx` (+ mobile) — replace the `dhaka | outside`
  radio with the shop's published fee/ETA when present; keep the area split as fallback.
- Provider dashboard — add fields so a shop can edit its delivery terms (new, out of scope
  for the map work but required for the data to exist).

## 6. Migration & rollout plan

1. **Additive migration** with the `alter table ... add column if not exists` above — safe on
   a live table, no backfill required (nulls = area tier).
2. **`create or replace`** both functions in the same migration; add pgTAP tests under
   `supabase/tests/` for: the new `nearby_clinics` columns, the fee computation in
   `create_shop_order` (published fee, free-delivery waiver, area fallback, and rejection of a
   mismatched client fee), and the radius check.
3. Ship read path first (cards can show published fee where set); enable the stricter
   `create_shop_order` validation only once shops have terms set, to avoid rejecting orders.
4. Backfill is optional and can be done per shop via the dashboard.

## 7. Risks

- **Order rejection**: tightening `create_shop_order` before shops set terms would break
  checkout. Mitigated by the null-fallback and the phased rollout (§6.3).
- **Money correctness**: the fee must be computed and enforced server-side; the client value
  is only cross-checked. This mirrors the existing guard and must stay that way.
- **Clinic regressions**: new columns are nullable and shop-only; `nearby_clinics` returns
  nulls for clinics, so vet/clinic flows are unaffected.

## 8. Decision needed

Approve the schema shape in §3 and the `create_shop_order` change in §4.2 before any
migration file is created. Until then, the map keeps using the derived area tier from
`deriveShopDelivery`, which remains the fallback even after this lands.
