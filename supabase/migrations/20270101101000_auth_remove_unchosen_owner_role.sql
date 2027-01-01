-- Every account used to get the pet owner role. It goes from people with an approved work or admin
-- role who never used the site as a pet owner. They can add it again themselves.

delete from public.user_roles o
where o.role = 'owner'
  and exists (
    select 1 from public.user_roles w
    where w.user_id = o.user_id and w.role <> 'owner' and w.status = 'verified'
  )
  and not exists (
    -- The sample pets every account on the live site was given for testing do not count
    select 1 from public.pets p
    where p.owner_id = o.user_id and p.id::text not like 'de500000-%'
  );
