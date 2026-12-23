-- Super admins get the same urgent rescue alerts as admins. Only the recipient role changed;
-- permissions on both functions stay as they were.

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
      where ur.role in ('admin', 'superadmin')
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

create or replace function public.escalate_unreviewed_rescue_reports()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_escalation_minutes integer := 15;
  v_overdue_record record;
  v_admin_id uuid;
  v_escalated_count integer := 0;
  v_escalated_ids uuid[] := array[]::uuid[];
  v_payload jsonb;
  v_district_name text;
begin
  -- Runs from cron or the service role; a signed-in caller must be an admin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'Unauthorized: only administrators can escalate reports';
  end if;

  -- Read configured escalation threshold (default 15)
  select coalesce((value#>>'{}')::integer, 15)
  into v_escalation_minutes
  from public.app_config
  where key = 'rescue_escalation_minutes';

  if v_escalation_minutes is null or v_escalation_minutes <= 0 then
    v_escalation_minutes := 15;
  end if;

  -- Scan for unreviewed urgent reports past threshold that have not yet been escalated
  for v_overdue_record in
    select id, species, urgency, area_text, district_id, kind, created_at
    from public.animal_reports
    where status = 'submitted'
      and urgency in ('high', 'critical')
      and escalated_at is null
      and created_at <= (now() - (v_escalation_minutes || ' minutes')::interval)
    order by created_at asc
  loop
    -- Mark as escalated
    update public.animal_reports
    set escalated_at = now(),
        updated_at = now()
    where id = v_overdue_record.id;

    v_escalated_ids := array_append(v_escalated_ids, v_overdue_record.id);
    v_escalated_count := v_escalated_count + 1;

    -- Lookup district name if present
    v_district_name := null;
    if v_overdue_record.district_id is not null then
      select name_bn into v_district_name
      from public.districts
      where id = v_overdue_record.district_id;
    end if;

    v_payload := jsonb_build_object(
      'report_id', v_overdue_record.id,
      'species', v_overdue_record.species,
      'urgency', v_overdue_record.urgency,
      'area_text', coalesce(v_overdue_record.area_text, v_district_name, 'Unknown'),
      'is_escalated', true,
      'elapsed_minutes', extract(epoch from (now() - v_overdue_record.created_at)) / 60,
      'title_bn', '🚨 [জরুরি এস্কেলেশন] উদ্ধার রিপোর্ট ' || v_escalation_minutes || ' মিনিট ধরে অমীমাংসিত',
      'title_en', '🚨 [Urgent Escalation] Rescue report unreviewed for ' || v_escalation_minutes || '+ minutes',
      'body_bn', 'রিপোর্ট #' || substr(v_overdue_record.id::text, 1, 8) || ' (' || coalesce(v_district_name, 'এলাকা') || ') এখনও কোনো পর্যালোচক গ্রহণ করেননি। অনতিবিলম্বে হস্তক্ষেপ করুন।',
      'body_en', 'Report #' || substr(v_overdue_record.id::text, 1, 8) || ' (' || coalesce(v_overdue_record.area_text, 'area') || ') is still unreviewed. Urgent admin action needed.'
    );

    -- Broadcast to all admins (Push + SMS + In-App)
    for v_admin_id in
      select distinct ur.user_id
      from public.user_roles ur
      where ur.role in ('admin', 'superadmin')
        and ur.status = 'verified'
    loop
      perform public.notify(
        v_admin_id,
        'urgent_rescue_escalation',
        v_payload,
        array['push', 'sms', 'in_app']
      );
    end loop;
  end loop;

  return jsonb_build_object(
    'success', true,
    'escalated_count', v_escalated_count,
    'escalated_ids', v_escalated_ids,
    'threshold_minutes', v_escalation_minutes
  );
end;
$function$;
