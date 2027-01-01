-- supabase/tests/app_download_switches.sql
-- Each app download has its own switch, and only a super admin can change it

begin;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-0a0e-0000-0000-000000000001', 'release-0a0e-1@pranora.test'),
  ('11111111-0a0e-0000-0000-000000000002', 'release-0a0e-2@pranora.test');
alter table public.user_roles disable trigger user;
insert into public.user_roles (user_id, role, status)
values ('11111111-0a0e-0000-0000-000000000001', 'superadmin', 'verified')
on conflict (user_id, role) do update set status = 'verified';
alter table public.user_roles enable trigger user;

create function pg_temp.act_as(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '11111111-0a0e-0000-0000-00000000000' || p_n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', '11111111-0a0e-0000-0000-00000000000' || p_n, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.seen() returns text language sql as $$
  select concat_ws(' ', status, android_on, ios_on, apk_on, apk_url) from public.app_release_config where id = 'default'
$$;

select ok((select not apk_on or apk_url is not null from public.app_release_config), 'what is on has a link');

select pg_temp.act_as(2);
select throws_ok($$select public.update_app_release_config('public', 'v9', p_apk_url => 'https://a.test/x.apk', p_apk_on => true)$$,
  '42501', null, 'an ordinary person cannot change the downloads');

select pg_temp.act_as(1);
select lives_ok($$select public.update_app_release_config('public', 'v2', p_apk_url => 'https://a.test/x.apk',
    p_android_on => false, p_ios_on => false, p_apk_on => true)$$, 'a super admin switches the APK on');
select is(pg_temp.seen(), 'public f f t https://a.test/x.apk', 'only the APK is on');
select lives_ok($$select public.update_app_release_config('in_progress', 'v2', p_apk_url => 'https://a.test/x.apk',
    p_android_on => false, p_ios_on => false, p_apk_on => false)$$, 'and off again');
select is(pg_temp.seen(), 'in_progress f f f https://a.test/x.apk', 'the link stays saved');
select throws_ok($$select public.update_app_release_config('public', 'v2', p_android_on => false, p_ios_on => true, p_apk_on => false)$$,
  '23514', null, 'nothing is on without a link');
select lives_ok($$select public.update_app_release_config('public', 'v2', null, null, 'https://a.test/x.apk')$$,
  'an installed app without the switches can still save');
select is(pg_temp.seen(), 'public f f t https://a.test/x.apk', 'and its public status switches on the links it has');

select set_config('role', 'anon', true);
select is(pg_temp.seen(), 'public f f t https://a.test/x.apk', 'visitors can read the switches');

reset role;
select * from finish();
rollback;
