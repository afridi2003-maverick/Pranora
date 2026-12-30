-- PostGIS is in the public schema, so the Data API reaches its table spatial_ref_sys, which has no
-- row security. Only Supabase Support can move the extension to the extensions schema. These
-- functions fix their own search_path, so they must know that schema before the move. Until then
-- nothing changes for them.
do $$
declare
  v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and (p.prosrc ~* '\m(st_\w+|geometry|geography)\M')
      and 'search_path=public' = any (p.proconfig)
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
  loop
    execute format('alter function %s set search_path = public, extensions', v_function);
  end loop;
end;
$$;
