/**
 * send-reminders — Supabase Edge Function
 * HLT-2 & HLT-6: In-app, push & SMS reminders with pg_cron
 * Owner: afridi | Sprint: S5/S6
 *
 * Called by pg_cron every 15 minutes via trigger_send_reminders().
 * 1. Queries due reminders (vaccine, medicine, checkup, etc.).
 * 2. Asks send_booking_reminders() to notify owners 24h and 1h before a confirmed booking.
 * 3. Dispatches notifications: in-app, push, and SMS (when user has phone & opt-in).
 * 4. Advances repeating reminders or marks one-shot done.
 * Reminders more than a day late are not sent: repeating ones move to their next time,
 * one-shot ones stay open in the owner's list.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { nextRemindAt, tooLateSince } from './schedule.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const LOOK_AHEAD_MINUTES = 1;

interface ReminderRow {
  id: string;
  pet_id: string;
  owner_id: string;
  type: string;
  title: string;
  remind_at: string;
  repeat_days: number | null;
  vaccination_id: string | null;
  is_done: boolean;
  last_sent_at: string | null;
}

interface ProfileRow {
  id: string;
  phone: string | null;
  locale: string | null;
  sms_opt_in: boolean | null;
}

interface PetRow {
  id: string;
  name: string;
}

interface SentBookingReminder {
  booking_id: string;
  owner_id: string;
  code: string;
  starts_at: string;
  reminder_window: '24h' | '1h';
}

/** Map reminder_type → notification template key */
function templateKeyForType(type: string): string {
  const map: Record<string, string> = {
    vaccine:   'vaccine_due',
    deworming: 'vaccine_due',
    flea_tick: 'vaccine_due',
    medicine:  'vaccine_due',
    grooming:  'booking_reminder',
    checkup:   'booking_reminder',
    custom:    'booking_reminder',
  };
  return map[type] ?? 'booking_reminder';
}

function buildSmsText(type: string, title: string, petName: string, locale: string): string {
  if (type === 'vaccine' || type === 'deworming' || type === 'flea_tick') {
    if (locale === 'en') {
      return `[Pranora] Reminder: ${petName}'s vaccine (${title}) is due soon. Check details in Pranora app.`;
    }
    return `[প্রণোরা] সতর্কতা: আপনার পোষা প্রাণী ${petName}-এর টিকা (${title}) আসন্ন। Pranora অ্যাপে বিস্তারিত দেখুন।`;
  }

  if (locale === 'en') {
    return `[Pranora] Health Alert: ${title} for ${petName}.`;
  }
  return `[প্রণোরা] স্বাস্থ্য স্মরণিকা: ${petName}-এর জন্য ${title}।`;
}

function buildAppointmentSmsText(bookingCode: string, startsAt: string, locale: string): string {
  const timeFormatted = new Date(startsAt).toLocaleTimeString(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short',
  });

  if (locale === 'en') {
    return `[Pranora] Reminder: Your clinic appointment (Booking #${bookingCode}) is at ${timeFormatted}. Please arrive 10m early.`;
  }
  return `[প্রণোরা] অ্যাপয়েন্টমেন্ট স্মরণিকা: আপনার বুকিং #${bookingCode} ${timeFormatted}-এ নির্ধারিত। ১০ মিনিট আগে উপস্থিত থাকুন।`;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  // Require bearer token matching service-role key or dedicated CRON_SECRET
  const authHeader = req.headers.get('Authorization') || '';
  const cronSecret = Deno.env.get('CRON_SECRET');
  const expectedServiceBearer = `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;
  const expectedCronBearer = cronSecret ? `Bearer ${cronSecret}` : null;
  if (
    authHeader !== expectedServiceBearer &&
    (!expectedCronBearer || authHeader !== expectedCronBearer)
  ) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const now = new Date();
  const cutoff = new Date(now.getTime() + LOOK_AHEAD_MINUTES * 60_000).toISOString();

  const tooLate = tooLateSince(now);

  // 1. Fetch pending, due reminders
  const { data: reminders, error: fetchError } = await supabase
    .from('reminders')
    .select('id, pet_id, owner_id, type, title, remind_at, repeat_days, vaccination_id, is_done, last_sent_at')
    .eq('is_done', false)
    .lte('remind_at', cutoff)
    .or(`remind_at.gte.${tooLate.toISOString()},repeat_days.gt.0`)
    .returns<ReminderRow[]>();

  if (fetchError) {
    console.error('[send-reminders] fetch error:', fetchError.message);
    return new Response(JSON.stringify({ error: fetchError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let sent = 0;
  let smsSent = 0;
  let skipped = 0;

  if (reminders && reminders.length > 0) {
    for (const reminder of reminders) {
      try {
        if (new Date(reminder.remind_at) < tooLate) {
          if (reminder.repeat_days) {
            const next = nextRemindAt(reminder.remind_at, reminder.repeat_days, now);
            await supabase
              .from('reminders')
              .update({ remind_at: next.toISOString() })
              .eq('id', reminder.id);
          }
          skipped++;
          continue;
        }

        // Fetch owner profile for phone & sms preference
        const { data: profile } = await supabase
          .from('profiles')
          .select('id, phone, locale, sms_opt_in')
          .eq('id', reminder.owner_id)
          .single<ProfileRow>();

        // Fetch pet name
        const { data: pet } = await supabase
          .from('pets')
          .select('id, name')
          .eq('id', reminder.pet_id)
          .single<PetRow>();

        const petName = pet?.name ?? 'Pet';
        const userLocale = profile?.locale ?? 'bn';

        // Base channels: in-app + push
        const channels = ['in_app', 'push'];

        // HLT-6: Require explicit opt-in (`sms_opt_in === true`) before dispatching SMS
        const shouldSendSms = Boolean(profile?.phone && profile.sms_opt_in === true);
        if (shouldSendSms) {
          channels.push('sms');
        }

        // Fire notify() RPC
        const rpcArgs = {
          p_user_id:     reminder.owner_id,
          p_template_key: templateKeyForType(reminder.type),
          p_data: {
            reminder_id:    reminder.id,
            pet_id:         reminder.pet_id,
            pet_name:       petName,
            reminder_type:  reminder.type,
            vaccination_id: reminder.vaccination_id,
          },
          p_channels: channels,
        };

        const { error: notifyError } = await supabase.rpc('notify', rpcArgs);
        if (notifyError) {
          // FIND-32: a failed notify must NOT mark the reminder as sent/done.
          // Skip it so the next run retries instead of silently dropping it.
          console.warn(`[send-reminders] notify failed for ${reminder.id}:`, notifyError.message);
          continue;
        }

        // Direct SMS invocation if enabled (HLT-6)
        if (shouldSendSms && profile?.phone) {
          try {
            const smsMessage = buildSmsText(reminder.type, reminder.title, petName, userLocale);
            const { error: smsFnErr } = await supabase.functions.invoke('send-sms', {
              body: {
                recipient: profile.phone,
                message: smsMessage,
              },
            });
            if (smsFnErr) {
              console.warn(`[send-reminders] send-sms returned error for ${reminder.id}:`, smsFnErr.message);
            } else {
              smsSent++;
            }
          } catch (smsErr) {
            console.warn(`[send-reminders] SMS dispatch error for ${reminder.id}:`, smsErr);
          }
        }

        // Advance or mark done
        if (reminder.repeat_days && reminder.repeat_days > 0) {
          const next = nextRemindAt(reminder.remind_at, reminder.repeat_days, now);
          await supabase
            .from('reminders')
            .update({
              last_sent_at: now.toISOString(),
              remind_at:    next.toISOString(),
            })
            .eq('id', reminder.id);
        } else {
          await supabase
            .from('reminders')
            .update({
              is_done:      true,
              last_sent_at: now.toISOString(),
            })
            .eq('id', reminder.id);
        }

        sent++;
      } catch (err) {
        console.error(`[send-reminders] unexpected error for ${reminder.id}:`, err);
        skipped++;
      }
    }
  }

  // 2. Appointments: the database notifies the owner once per window and returns what it sent.
  let bookingsSent = 0;
  const { data: bookingReminders, error: bookingError } = await supabase
    .rpc('send_booking_reminders')
    .returns<SentBookingReminder[]>();
  if (bookingError) {
    console.error('[send-reminders] booking reminders failed:', bookingError.message);
  }

  for (const booking of bookingReminders ?? []) {
    bookingsSent++;
    if (booking.reminder_window !== '24h') continue;

    // HLT-6: the 24h reminder also goes by SMS to people who asked for it
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, phone, locale, sms_opt_in')
        .eq('id', booking.owner_id)
        .single<ProfileRow>();
      if (!profile?.phone || profile.sms_opt_in !== true) continue;

      const { error: smsFnErr } = await supabase.functions.invoke('send-sms', {
        body: {
          recipient: profile.phone,
          message: buildAppointmentSmsText(booking.code, booking.starts_at, profile.locale ?? 'bn'),
        },
      });
      if (smsFnErr) {
        console.warn(`[send-reminders] send-sms error for booking ${booking.booking_id}:`, smsFnErr.message);
      } else {
        smsSent++;
      }
    } catch (smsErr) {
      console.warn(`[send-reminders] SMS dispatch error for booking ${booking.booking_id}:`, smsErr);
    }
  }

  console.log(`[send-reminders] done — sent: ${sent}, bookingsSent: ${bookingsSent}, smsSent: ${smsSent}, skipped: ${skipped}`);
  return new Response(JSON.stringify({ sent, bookingsSent, smsSent, skipped }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
