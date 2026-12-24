-- ============================================================
-- High and critical rescue reports could not be saved
--
-- 1. The alert trigger read providers.verified and providers.district_id, which
--    do not exist, so every urgent insert was rolled back.
-- 2. notify() and create_notification() refused calls made on behalf of an
--    ordinary user, which also blocked trusted database functions. Clients are
--    kept out by EXECUTE privileges instead, enforced again below.
-- ============================================================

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
begin
  case p_template_key
    when 'booking_confirmed' then
      v_title_bn := 'বুকিং নিশ্চিত হয়েছে';
      v_title_en := 'Booking Confirmed';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনার বুকিং সফলভাবে নিশ্চিত হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'Your booking has been successfully confirmed.');
    when 'booking_cancelled' then
      v_title_bn := 'বুকিং বাতিল হয়েছে';
      v_title_en := 'Booking Cancelled';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনার বুকিংটি বাতিল করা হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'Your booking has been cancelled.');
    when 'urgent_rescue' then
      v_title_bn := 'জরুরি উদ্ধার রিপোর্ট';
      v_title_en := 'Urgent Rescue Report';
      v_body_bn  := coalesce(p_data->>'body_bn', 'জরুরি উদ্ধার রিপোর্ট জমা হয়েছে — দ্রুত মনোযোগ দিন।');
      v_body_en  := coalesce(p_data->>'body_en', 'An urgent rescue report has been submitted — needs immediate attention.');
    when 'rescue_assigned' then
      v_title_bn := 'উদ্ধার নিযুক্ত করা হয়েছে';
      v_title_en := 'Rescue Assigned';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনাকে একটি উদ্ধারের দায়িত্ব দেওয়া হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'You have been assigned to a rescue case.');
    when 'otp' then
      v_title_bn := 'OTP কোড';
      v_title_en := 'OTP Code';
      v_body_bn  := coalesce(p_data->>'body_bn', 'আপনার Pranora OTP কোড পাঠানো হয়েছে।');
      v_body_en  := coalesce(p_data->>'body_en', 'Your Pranora OTP code has been sent.');
    else
      v_title_bn := coalesce(p_data->>'title_bn', 'বিজ্ঞপ্তি');
      v_title_en := coalesce(p_data->>'title_en', 'Notification');
      v_body_bn  := coalesce(p_data->>'body_bn', '');
      v_body_en  := coalesce(p_data->>'body_en', '');
  end case;

  if 'in_app' = any(p_channels) then
    v_created_id := public.create_notification(
      p_user_id, v_title_bn, v_title_en, v_body_bn, v_body_en, p_data, 'in_app'
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'notificationId', v_created_id,
    'channels', p_channels
  );
end;
$function$;

create or replace function public.create_notification(p_user_id uuid, p_title_bn text, p_title_en text, p_body_bn text, p_body_en text, p_data jsonb DEFAULT '{}'::jsonb, p_channel text DEFAULT 'in_app'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_notification_id uuid;
begin
  insert into public.notifications (
    user_id, title_bn, title_en, body_bn, body_en, data, channel, created_at
  ) values (
    p_user_id, p_title_bn, p_title_en, p_body_bn, p_body_en,
    coalesce(p_data, '{}'::jsonb), coalesce(p_channel, 'in_app'), now()
  )
  returning id into v_notification_id;

  return v_notification_id;
end;
$function$;

revoke all on function public.notify(uuid, text, jsonb, text[]) from public, anon, authenticated;
revoke all on function public.create_notification(uuid, text, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.notify(uuid, text, jsonb, text[]) to service_role;
grant execute on function public.create_notification(uuid, text, text, text, text, jsonb, text) to service_role;

create or replace function public.notify_urgent_rescue_report(p_report_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_report public.animal_reports%rowtype;
  v_recipient_count integer := 0;
  v_reviewer_id uuid;
  v_payload jsonb;
  v_recipients uuid[] := array[]::uuid[];
  v_district_name text;
begin
  select * into v_report
  from public.animal_reports
  where id = p_report_id;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Report not found');
  end if;

  -- Only high or critical urgency triggers urgent alert
  if v_report.urgency not in ('high', 'critical') then
    return jsonb_build_object('success', false, 'skipped', 'Not urgent report');
  end if;

  -- Resolve district name if available
  if v_report.district_id is not null then
    select name_bn into v_district_name
    from public.districts
    where id = v_report.district_id;
  end if;

  v_payload := jsonb_build_object(
    'report_id', v_report.id,
    'species', v_report.species,
    'urgency', v_report.urgency,
    'area_text', coalesce(v_report.area_text, v_district_name, 'Unknown'),
    'kind', v_report.kind,
    'title_bn', case v_report.urgency
                  when 'critical' then '🚨 অতি জরুরি উদ্ধার রিপোর্ট (' || coalesce(v_district_name, 'স্থান অনির্দিষ্ট') || ')'
                  else '⚠️ জরুরি উদ্ধার রিপোর্ট (' || coalesce(v_district_name, 'স্থান অনির্দিষ্ট') || ')'
                end,
    'title_en', case v_report.urgency
                  when 'critical' then '🚨 Critical Rescue Report (' || coalesce(v_report.area_text, 'Unknown area') || ')'
                  else '⚠️ High Urgency Rescue Report (' || coalesce(v_report.area_text, 'Unknown area') || ')'
                end,
    'body_bn', 'নতুন ' || v_report.species::text || ' উদ্ধারের আবেদন জমা পড়েছে। জরুরি মাত্রা: ' || v_report.urgency::text || '। দ্রুত পর্যালোচনা করুন।',
    'body_en', 'New ' || v_report.species::text || ' rescue report submitted. Urgency: ' || v_report.urgency::text || '. Immediate review required.'
  );

  -- 1) Find verified shelters in that district
  for v_reviewer_id in
    select distinct p.owner_user_id
    from public.providers p
    join public.user_roles ur on ur.user_id = p.owner_user_id
    where p.type = 'shelter'
      and p.verification = 'verified'
      and ur.role = 'shelter'
      and ur.status = 'verified'
      and (
        v_report.district_id is null
        or exists (
          select 1
          from public.provider_locations pl
          join public.upazilas u on u.id = pl.upazila_id
          where pl.provider_id = p.id
            and u.district_id = v_report.district_id
        )
      )
  loop
    v_recipients := array_append(v_recipients, v_reviewer_id);
    perform public.notify(
      v_reviewer_id,
      'urgent_rescue',
      v_payload,
      array['push', 'sms', 'in_app']
    );
    v_recipient_count := v_recipient_count + 1;
  end loop;

  -- 2) If no local shelter reviewers found, fallback immediately to admins
  if v_recipient_count = 0 then
    for v_reviewer_id in
      select distinct ur.user_id
      from public.user_roles ur
      where ur.role = 'admin'
        and ur.status = 'verified'
    loop
      v_recipients := array_append(v_recipients, v_reviewer_id);
      perform public.notify(
        v_reviewer_id,
        'urgent_rescue',
        v_payload,
        array['push', 'sms', 'in_app']
      );
      v_recipient_count := v_recipient_count + 1;
    end loop;
  end if;

  return jsonb_build_object(
    'success', true,
    'report_id', p_report_id,
    'alerted_count', v_recipient_count,
    'recipients', v_recipients
  );
end;
$function$;

create or replace function public.trg_urgent_rescue_report_alert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.urgency in ('high', 'critical') and new.status = 'submitted' then
    -- An alert problem must never cost us the report itself
    begin
      perform public.notify_urgent_rescue_report(new.id);
    exception when others then
      raise warning 'urgent rescue alert failed for report %: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$function$;

-- Called by the trigger and by the rescue-alert edge function, never by clients
revoke all on function public.notify_urgent_rescue_report(uuid) from public, anon, authenticated;
grant execute on function public.notify_urgent_rescue_report(uuid) to service_role;
