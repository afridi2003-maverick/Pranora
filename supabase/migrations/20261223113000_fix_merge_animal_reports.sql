-- ============================================================
-- Merging duplicate rescue reports
--
-- The case note was written to a column that does not exist, and the function
-- never checked who was calling it.
-- ============================================================

create or replace function public.merge_animal_reports(p_duplicate_id uuid, p_target_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dup record;
  v_target record;
  v_target_case_id uuid;
begin
  if not (public.is_admin() or public.has_role('shelter'::user_role)) then
    raise exception 'Unauthorized: only shelters and admins can merge reports';
  end if;

  if p_duplicate_id = p_target_id then
    raise exception 'Cannot merge a report into itself';
  end if;

  select * into v_dup
    from public.animal_reports
   where id = p_duplicate_id;

  if not found then
    raise exception 'Duplicate report not found';
  end if;

  select * into v_target
    from public.animal_reports
   where id = p_target_id;

  if not found then
    raise exception 'Target report not found';
  end if;

  -- Close duplicate report and point to target
  update public.animal_reports
     set duplicate_of = p_target_id,
         status = 'closed',
         updated_at = now()
   where id = p_duplicate_id;

  -- Close any rescue case associated with duplicate report
  update public.rescue_cases
     set status = 'closed',
         outcome = 'other',
         outcome_note = 'একই প্রাণীর পূর্ববর্তী রিপোর্ট ' || p_target_id || '-এ একীভূত করা হয়েছে (Duplicate merged)',
         closed_at = now(),
         updated_at = now()
   where report_id = p_duplicate_id
     and status <> 'closed';

  -- Check if target report has an active case
  select id into v_target_case_id
    from public.rescue_cases
   where report_id = p_target_id;

  if v_target_case_id is not null then
    -- Insert a merge log update into target case
    insert into public.rescue_case_updates (
      case_id,
      author_id,
      note,
      photos,
      created_at
    ) values (
      v_target_case_id,
      auth.uid(),
      'নকল রিপোর্ট সংযুক্ত করা হয়েছে (# ' || substring(p_duplicate_id::text from 1 for 8) || '). বিবরণ: ' || coalesce(v_dup.description, 'কোনো বিবরণ নেই'),
      coalesce(v_dup.photos, '{}'),
      now()
    );
  end if;

  -- Notify duplicate reporter
  perform public.create_notification(
    v_dup.reporter_id,
    'আপনার রিপোর্টটি একটি চলমান উদ্ধার কেসের সাথে সংযুক্ত করা হয়েছে',
    'Your rescue report was merged with an ongoing case',
    'একই এলাকায় একই প্রাণীর পূর্ববর্তী রিপোর্টের সাথে আপনার রিপোর্টটি একীভূত করা হয়েছে। উদ্ধারকারী দল কাজ করছে।',
    'Your report was merged with an existing rescue case in the same location. Rescuers are actively handling it.',
    jsonb_build_object(
      'type', 'report_merged',
      'duplicate_id', p_duplicate_id,
      'target_id', p_target_id
    ),
    'in_app'
  );

  return true;
end;
$function$;
