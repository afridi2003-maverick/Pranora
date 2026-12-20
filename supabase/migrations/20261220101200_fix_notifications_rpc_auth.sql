-- Forward-fix migration for BUG-12
-- Restrict create_notification and notify SECURITY DEFINER RPCs to service_role/admin
-- to prevent arbitrary spoofed notifications across users.

create or replace function public.create_notification(
  p_user_id uuid,
  p_title_bn text,
  p_title_en text,
  p_body_bn text,
  p_body_en text,
  p_data jsonb default '{}'::jsonb,
  p_channel text default 'in_app'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notification_id uuid;
begin
  if auth.role() is distinct from 'service_role' and not public.is_admin() then
    raise exception 'Unauthorized: notifications may only be created by admin or service_role';
  end if;

  insert into public.notifications (
    user_id, title_bn, title_en, body_bn, body_en, data, channel, created_at
  ) values (
    p_user_id, p_title_bn, p_title_en, p_body_bn, p_body_en,
    coalesce(p_data, '{}'::jsonb), coalesce(p_channel, 'in_app'), now()
  )
  returning id into v_notification_id;

  return v_notification_id;
end;
$$;

create or replace function public.notify(
  p_user_id uuid,
  p_template_key text,
  p_data jsonb default '{}'::jsonb,
  p_channels text[] default array['in_app']
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title_bn text;
  v_title_en text;
  v_body_bn text;
  v_body_en text;
  v_created_id uuid;
begin
  if auth.role() is distinct from 'service_role' and not public.is_admin() then
    raise exception 'Unauthorized: notify may only be called by admin or service_role';
  end if;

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
$$;

revoke execute on function public.create_notification(uuid, text, text, text, text, jsonb, text) from public, anon, authenticated;
revoke execute on function public.notify(uuid, text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.create_notification(uuid, text, text, text, text, jsonb, text) to service_role;
grant execute on function public.notify(uuid, text, jsonb, text[]) to service_role;
