-- Forward-fix migration for BUG-13
-- Enforce completed booking status on review inserts and prevent authors from
-- modifying moderation flag is_hidden or foreign keys on review updates.

drop policy if exists "reviews: author insert completed" on public.reviews;
create policy "reviews: author insert completed"
  on public.reviews for insert
  with check (
    auth.uid() = author_id
    and is_hidden = false
    and exists (
      select 1 from public.bookings b
      join public.provider_locations pl on pl.id = b.location_id
      where b.id = booking_id
        and b.owner_id = auth.uid()
        and b.status = 'completed'
        and pl.provider_id = reviews.provider_id
    )
  );

create or replace function public.guard_review_author_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;

  if new.is_hidden is distinct from old.is_hidden
     or new.provider_id is distinct from old.provider_id
     or new.booking_id is distinct from old.booking_id
     or new.author_id is distinct from old.author_id then
    raise exception 'Unauthorized review modification: cannot change moderation flag or linked entities';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_review_author_update on public.reviews;
create trigger trg_guard_review_author_update
  before update on public.reviews
  for each row execute function public.guard_review_author_update();
