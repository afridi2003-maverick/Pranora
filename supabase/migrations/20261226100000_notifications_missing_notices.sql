-- ============================================================
-- Notices that never reached people
--
-- 1. notify() is closed to signed-in users, so approving a role or a provider from the
--    admin pages told nobody. The database now writes these notices itself.
-- 2. Confirmed and cancelled bookings had a text but nothing sent it.
-- 3. Appointment reminders went out only by SMS, 24 hours before. The 1 hour one was
--    saved and never sent.
-- 4. Vaccine and medicine reminders arrived with an empty body.
--
-- A notice that fails is reported as a warning and never undoes the change it is about.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Texts
-- ------------------------------------------------------------
create or replace function public.booking_time_text(p_at timestamptz, p_locale text)
returns text
language sql
stable
set search_path = public
as $$
  select case when p_locale = 'bn' then
    translate(to_char(t, 'DD/MM/YYYY'), '0123456789', '০১২৩৪৫৬৭৮৯') || ', '
    || case
         when extract(hour from t) < 4 then 'রাত'
         when extract(hour from t) < 6 then 'ভোর'
         when extract(hour from t) < 12 then 'সকাল'
         when extract(hour from t) < 15 then 'দুপুর'
         when extract(hour from t) < 18 then 'বিকাল'
         when extract(hour from t) < 20 then 'সন্ধ্যা'
         else 'রাত'
       end
    || ' ' || translate(to_char(t, 'FMHH12:MI'), '0123456789', '০১২৩৪৫৬৭৮৯')
  else to_char(t, 'DD/MM/YYYY, FMHH12:MI AM')
  end
  from (select p_at at time zone 'Asia/Dhaka' as t) as dhaka
$$;

revoke all on function public.booking_time_text(timestamptz, text) from public, anon, authenticated;

-- Same as before, plus the vaccine_due and booking_reminder texts. The name of a medicine or
-- treatment is left out: it is medical data and does not belong in a notice.
create or replace function public.notify(p_user_id uuid, p_template_key text, p_data jsonb DEFAULT '{}'::jsonb, p_channels text[] DEFAULT ARRAY['in_app'::text])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_title_bn text;
  v_title_en text;
  v_body_bn text;
  v_body_en text;
  v_created_id uuid;
  v_pet text := nullif(btrim(p_data->>'pet_name'), '');
begin
  case
    when p_template_key = 'booking_confirmed' then
      v_title_bn := 'বুকিং নিশ্চিত হয়েছে';
      v_title_en := 'Booking Confirmed';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনার বুকিং সফলভাবে নিশ্চিত হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'Your booking has been successfully confirmed.');
    when p_template_key = 'booking_cancelled' then
      v_title_bn := 'বুকিং বাতিল হয়েছে';
      v_title_en := 'Booking Cancelled';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনার বুকিংটি বাতিল করা হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'Your booking has been cancelled.');
    when p_template_key = 'urgent_rescue' then
      v_title_bn := 'জরুরি উদ্ধার রিপোর্ট';
      v_title_en := 'Urgent Rescue Report';
      v_body_bn  := coalesce(p_data->>'body_bn', 'জরুরি উদ্ধার রিপোর্ট জমা হয়েছে — দ্রুত মনোযোগ দিন।');
      v_body_en  := coalesce(p_data->>'body_en', 'An urgent rescue report has been submitted — needs immediate attention.');
    when p_template_key = 'rescue_assigned' then
      v_title_bn := 'উদ্ধার নিযুক্ত করা হয়েছে';
      v_title_en := 'Rescue Assigned';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনাকে একটি উদ্ধারের দায়িত্ব দেওয়া হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'You have been assigned to a rescue case.');
    when p_template_key = 'otp' then
      v_title_bn := 'OTP কোড';
      v_title_en := 'OTP Code';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনার Pranora OTP কোড পাঠানো হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'Your Pranora OTP code has been sent.');
    -- Health reminders. send-reminders uses either key for them, so the type decides.
    when p_template_key in ('vaccine_due', 'booking_reminder') and p_data ? 'reminder_type' then
      v_title_bn := case p_data->>'reminder_type'
        when 'vaccine' then 'টিকার সময় হয়েছে'
        when 'deworming' then 'কৃমিনাশকের সময় হয়েছে'
        when 'flea_tick' then 'উকুন ও আঁটুলি প্রতিরোধের সময় হয়েছে'
        when 'medicine' then 'ওষুধের সময় হয়েছে'
        when 'grooming' then 'গ্রুমিংয়ের সময় হয়েছে'
        when 'checkup' then 'চেকআপের সময় হয়েছে'
        else 'আপনার স্মরণিকা'
      end;
      v_title_en := case p_data->>'reminder_type'
        when 'vaccine' then 'Vaccine is due'
        when 'deworming' then 'Deworming is due'
        when 'flea_tick' then 'Flea and tick care is due'
        when 'medicine' then 'Time for medicine'
        when 'grooming' then 'Time for grooming'
        when 'checkup' then 'Time for a check-up'
        else 'Your reminder'
      end;
      v_body_bn := coalesce('পোষা প্রাণী: ' || v_pet || '। ', '') || 'বিস্তারিত স্মরণিকা পাতায় দেখুন।';
      v_body_en := coalesce('Pet: ' || v_pet || '. ', '') || 'See the details on your reminders page.';
      p_data := (p_data - 'title') || jsonb_build_object('screen', 'health');
    when p_template_key = 'booking_reminder' then
      v_title_bn := coalesce(p_data->>'title_bn', 'অ্যাপয়েন্টমেন্টের স্মরণিকা');
      v_title_en := coalesce(p_data->>'title_en', 'Appointment reminder');
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনার একটি অ্যাপয়েন্টমেন্ট আছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'You have an upcoming appointment.');
    else
      v_title_bn := coalesce(p_data->>'title_bn', 'বিজ্ঞপ্তি');
      v_title_en := coalesce(p_data->>'title_en', 'Notification');
      v_body_bn  := coalesce(p_data->>'body_bn', '');
      v_body_en  := coalesce(p_data->>'body_en', '');
  end case;

  if 'in_app' = any(p_channels) then
    v_created_id := public.create_notification(
      p_user_id, v_title_bn, v_title_en, v_body_bn, v_body_en,
      p_data - array['title_bn', 'title_en', 'body_bn', 'body_en'], 'in_app'
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'notificationId', v_created_id,
    'channels', p_channels
  );
end;
$function$;

revoke all on function public.notify(uuid, text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.notify(uuid, text, jsonb, text[]) to service_role;

-- ------------------------------------------------------------
-- 2. Role requests
-- ------------------------------------------------------------
-- The reason an admin gives, so the person can read it in the notice.
alter table public.user_roles add column if not exists review_note text;

create or replace function public.notify_role_reviewed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean := new.status = 'verified';
  v_note text := nullif(btrim(new.review_note), '');
  v_role_bn text;
  v_role_en text;
begin
  -- Registering another business sets a person's own role back and forth.
  if auth.uid() = new.user_id then
    return null;
  end if;

  v_role_bn := case new.role::text
    when 'rescuer' then 'উদ্ধারকারী'
    when 'shelter' then 'শেল্টার'
    when 'adoption_lister' then 'দত্তক তালিকাকারী'
    when 'vet' then 'ভেটেরিনারি চিকিৎসক'
    when 'provider' then 'সেবাদাতা'
    when 'admin' then 'অ্যাডমিন'
    when 'superadmin' then 'সুপার অ্যাডমিন'
    else new.role::text
  end;
  v_role_en := case new.role::text
    when 'rescuer' then 'Rescuer'
    when 'shelter' then 'Shelter'
    when 'adoption_lister' then 'Adoption lister'
    when 'vet' then 'Vet'
    when 'provider' then 'Service provider'
    when 'admin' then 'Admin'
    when 'superadmin' then 'Super admin'
    else new.role::text
  end;

  perform public.notify(new.user_id, 'role_verified', jsonb_build_object(
    'type', 'role_reviewed',
    'role', new.role,
    'status', new.status,
    'title_bn', case when v_ok then 'আবেদন অনুমোদিত হয়েছে' else 'আবেদন অনুমোদিত হয়নি' end,
    'title_en', case when v_ok then 'Request approved' else 'Request not approved' end,
    'body_bn', case
      when v_ok then 'ভূমিকা: ' || v_role_bn || '। এখন আপনার ড্যাশবোর্ড খুলতে পারবেন।'
      else 'ভূমিকা: ' || v_role_bn || '। '
           || coalesce('কারণ: ' || v_note, 'আরও জানতে আমাদের সাথে যোগাযোগ করুন।')
    end,
    'body_en', case
      when v_ok then 'Role: ' || v_role_en || '. You can now open your dashboard.'
      else 'Role: ' || v_role_en || '. ' || coalesce('Reason: ' || v_note, 'Contact us to learn more.')
    end
  ));
  return null;
exception when others then
  raise warning 'notify_role_reviewed failed: %', sqlstate;
  return null;
end;
$$;

revoke all on function public.notify_role_reviewed() from public, anon, authenticated;

drop trigger if exists trg_notify_role_reviewed on public.user_roles;
create trigger trg_notify_role_reviewed
  after update of status on public.user_roles
  for each row
  when (old.status is distinct from new.status and new.status in ('verified', 'rejected'))
  execute function public.notify_role_reviewed();

-- ------------------------------------------------------------
-- 3. Clinics, shops, shelters and other providers
-- ------------------------------------------------------------
create or replace function public.notify_provider_reviewed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean := new.verification = 'verified';
  v_name_bn text := coalesce(nullif(btrim(new.name_bn), ''), new.name_en);
  v_name_en text := coalesce(nullif(btrim(new.name_en), ''), new.name_bn);
begin
  if new.owner_user_id is null or auth.uid() = new.owner_user_id then
    return null;
  end if;

  perform public.notify(new.owner_user_id, 'role_verified', jsonb_build_object(
    'type', 'provider_reviewed',
    'provider_id', new.id,
    'status', new.verification,
    'title_bn', case when v_ok then 'প্রতিষ্ঠান যাচাই সম্পন্ন' else 'প্রতিষ্ঠান যাচাই হয়নি' end,
    'title_en', case when v_ok then 'Business verified' else 'Business not verified' end,
    'body_bn', coalesce(v_name_bn || ': ', '') || case
      when v_ok then 'এখন প্রাণোরায় সবাই দেখতে পাবেন।'
      else 'আরও জানতে আমাদের সাথে যোগাযোগ করুন।' end,
    'body_en', coalesce(v_name_en || ': ', '') || case
      when v_ok then 'everyone can now see it on Pranora.'
      else 'contact us to learn more.' end
  ));
  return null;
exception when others then
  raise warning 'notify_provider_reviewed failed: %', sqlstate;
  return null;
end;
$$;

revoke all on function public.notify_provider_reviewed() from public, anon, authenticated;

drop trigger if exists trg_notify_provider_reviewed on public.providers;
create trigger trg_notify_provider_reviewed
  after update of verification on public.providers
  for each row
  when (old.verification is distinct from new.verification
        and new.verification in ('verified', 'rejected'))
  execute function public.notify_provider_reviewed();

-- ------------------------------------------------------------
-- 4. Bookings: the owner hears about a confirmation, and a cancellation by the provider
-- ------------------------------------------------------------
create or replace function public.notify_booking_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean := new.status = 'confirmed';
begin
  perform public.notify(
    new.owner_id,
    case when v_ok then 'booking_confirmed' else 'booking_cancelled' end,
    jsonb_build_object(
      'screen', 'booking',
      'booking_id', new.id,
      'code', new.code,
      'body_bn', 'বুকিং ' || new.code
        || coalesce(' (' || public.booking_time_text(new.starts_at, 'bn') || ')', '')
        || case when v_ok then ' নিশ্চিত হয়েছে।' else ' সেবাদাতা বাতিল করেছেন।' end,
      'body_en', 'Booking ' || new.code
        || coalesce(' (' || public.booking_time_text(new.starts_at, 'en') || ')', '')
        || case when v_ok then ' is confirmed.' else ' was cancelled by the provider.' end
    )
  );
  return null;
exception when others then
  raise warning 'notify_booking_status failed: %', sqlstate;
  return null;
end;
$$;

revoke all on function public.notify_booking_status() from public, anon, authenticated;

drop trigger if exists trg_notify_booking_status on public.bookings;
create trigger trg_notify_booking_status
  after update of status on public.bookings
  for each row
  when (old.status is distinct from new.status
        and new.status in ('confirmed', 'cancelled_by_provider'))
  execute function public.notify_booking_status();

-- ------------------------------------------------------------
-- 5. Appointment reminders, 24 hours and 1 hour before
-- ------------------------------------------------------------
-- Every confirmed booking gets both, unless the owner switched one off. A switched-off
-- reminder is a 'cancelled' row, so the two functions below now always leave one.

-- The table is written only through those functions. This policy also let a person add a row
-- for someone else's booking, which would switch that reminder off.
drop policy if exists "booking_reminders: owner can manage" on public.booking_reminders;

create or replace function public.schedule_booking_reminders(
  p_booking_id uuid,
  p_scheduled_at timestamptz,
  p_enable_24h boolean default true,
  p_enable_1h boolean default true,
  p_channel text default 'both'
)
returns setof booking_reminders
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_24h timestamptz := p_scheduled_at - interval '24 hours';
  v_1h timestamptz := p_scheduled_at - interval '1 hour';
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- FIND-19: only the booking owner (or an admin) may schedule its reminders.
  select owner_id into v_owner from public.bookings where id = p_booking_id;
  if v_owner is null then
    raise exception 'Booking not found';
  end if;
  if v_owner is distinct from v_user_id and not public.is_admin() then
    raise exception 'Unauthorized: cannot schedule reminders for another user''s booking';
  end if;

  if v_24h > now() then
    insert into public.booking_reminders (booking_id, user_id, reminder_window, remind_at, status, channel)
    values (p_booking_id, v_owner, '24h', v_24h, case when p_enable_24h then 'pending' else 'cancelled' end, p_channel)
    on conflict (booking_id, reminder_window)
    do update set remind_at = excluded.remind_at, status = excluded.status, channel = excluded.channel;
  end if;

  if v_1h > now() then
    insert into public.booking_reminders (booking_id, user_id, reminder_window, remind_at, status, channel)
    values (p_booking_id, v_owner, '1h', v_1h, case when p_enable_1h then 'pending' else 'cancelled' end, p_channel)
    on conflict (booking_id, reminder_window)
    do update set remind_at = excluded.remind_at, status = excluded.status, channel = excluded.channel;
  end if;

  return query
    select * from public.booking_reminders
    where booking_id = p_booking_id
    order by remind_at asc;
end;
$function$;

create or replace function public.cancel_booking_reminders(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.booking_reminders (booking_id, user_id, reminder_window, remind_at, status)
  select b.id, b.owner_id, w.name, coalesce(b.starts_at, now()) - w.before, 'cancelled'
  from public.bookings b
  cross join (values ('24h', interval '24 hours'), ('1h', interval '1 hour')) as w(name, before)
  where b.id = p_booking_id and b.owner_id = auth.uid()
  on conflict (booking_id, reminder_window)
  do update set status = 'cancelled'
  where booking_reminders.status = 'pending';
end;
$$;

-- Called by send-reminders every 15 minutes. Marks and notifies in one step, so nobody is told
-- twice, and returns what was sent so that the caller can add the SMS.
create or replace function public.send_booking_reminders()
returns table (booking_id uuid, owner_id uuid, code text, starts_at timestamptz, reminder_window text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row record;
begin
  for v_row in
    with due as (
      select b.id, b.owner_id, b.code, b.starts_at, w.name, b.starts_at - w.before as remind_at
      from public.bookings b
      cross join (values
        ('24h', interval '24 hours', interval '22 hours'),
        ('1h', interval '1 hour', interval '10 minutes')
      ) as w(name, before, too_late)
      where b.status = 'confirmed'
        and b.starts_at <= now() + w.before
        and b.starts_at > now() + w.too_late
    ), claimed as (
      insert into public.booking_reminders as r
        (booking_id, user_id, reminder_window, remind_at, sent_at, status)
      select d.id, d.owner_id, d.name, d.remind_at, now(), 'sent' from due d
      on conflict (booking_id, reminder_window)
      do update set status = 'sent', sent_at = now(), remind_at = excluded.remind_at
      -- A booking moved to another time is reminded again
      where r.status = 'pending'
         or (r.status = 'sent' and r.remind_at is distinct from excluded.remind_at)
      returning r.booking_id, r.reminder_window
    )
    select d.* from due d
    join claimed c on c.booking_id = d.id and c.reminder_window = d.name
  loop
    perform public.notify(v_row.owner_id, 'booking_reminder', jsonb_build_object(
      'screen', 'booking',
      'booking_id', v_row.id,
      'code', v_row.code,
      'title_bn', case when v_row.name = '1h' then 'একটু পরেই অ্যাপয়েন্টমেন্ট' else '২৪ ঘণ্টার মধ্যে অ্যাপয়েন্টমেন্ট' end,
      'title_en', case when v_row.name = '1h' then 'Your appointment is soon' else 'Your appointment is within 24 hours' end,
      'body_bn', 'বুকিং ' || v_row.code || ': ' || public.booking_time_text(v_row.starts_at, 'bn') || '।',
      'body_en', 'Booking ' || v_row.code || ': ' || public.booking_time_text(v_row.starts_at, 'en') || '.'
    ));

    booking_id := v_row.id;
    owner_id := v_row.owner_id;
    code := v_row.code;
    starts_at := v_row.starts_at;
    reminder_window := v_row.name;
    return next;
  end loop;
end;
$$;

revoke all on function public.send_booking_reminders() from public, anon, authenticated;
grant execute on function public.send_booking_reminders() to service_role;
