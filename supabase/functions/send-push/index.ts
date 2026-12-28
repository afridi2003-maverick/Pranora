/**
 * send-push: empties push_queue.
 *
 * The database calls it after a notice is written and every minute for retries, with the
 * secret in x-push-secret. Browsers are called directly, phones through Expo. It never logs a
 * title, an address of a device or a key.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  ApplicationServer,
  importVapidKeys,
  PushMessageError,
  Urgency,
} from 'jsr:@negrel/webpush@0.5.0';
import { EXPO_BATCH, isPhone, sendToPhones, type PhoneResult } from './expo.ts';
import { buildPhoneMessage, buildPushMessage, type PushText } from './message.ts';

const BATCH = EXPO_BATCH;
const MAX_ROUNDS = 5;
const SEND_TIMEOUT_MS = 10_000;

interface PushJob extends PushText {
  device_id: string;
  endpoint: string;
  /** Null for a phone. */
  p256dh: string | null;
  auth_key: string | null;
  ttl: number;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), SEND_TIMEOUT_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);

  const secret = Deno.env.get('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const vapidKeys = Deno.env.get('VAPID_KEYS');
  const contact = Deno.env.get('PUSH_CONTACT');
  // Phones do not need these keys, so they still get theirs
  if (!vapidKeys || !contact) {
    console.error('[send-push] VAPID_KEYS or PUSH_CONTACT is not set, browsers are skipped');
  }
  const server =
    vapidKeys && contact
      ? await ApplicationServer.new({
          contactInformation: contact,
          vapidKeys: await importVapidKeys(JSON.parse(vapidKeys)),
        })
      : null;
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } }
  );

  let sent = 0;
  let gone = 0;
  let failed = 0;

  async function finish(job: PushJob, result: PhoneResult) {
    if (result === 'gone') {
      // The person removed the permission, the browser or the app. Its queue goes with it.
      await supabase.from('push_devices').delete().eq('id', job.device_id);
      gone++;
    } else if (result === 'failed') {
      // Stays in the queue; claim_push_jobs has already booked the next try
      failed++;
    } else {
      await supabase
        .from('push_queue')
        .delete()
        .eq('notification_id', job.notification_id)
        .eq('device_id', job.device_id);
      sent++;
    }
  }

  async function sendPhones(jobs: PushJob[]) {
    if (jobs.length === 0) return;
    let results: PhoneResult[];
    try {
      results = await sendToPhones(
        jobs.map(buildPhoneMessage),
        Deno.env.get('EXPO_ACCESS_TOKEN'),
        SEND_TIMEOUT_MS
      );
    } catch (err) {
      console.warn('[send-push] phones not sent:', (err as Error).name);
      results = jobs.map(() => 'failed');
    }
    await Promise.all(jobs.map((job, i) => finish(job, results[i])));
  }

  async function sendBrowser(job: PushJob) {
    if (!server) return finish(job, 'failed');
    try {
      await withTimeout(
        server
          .subscribe({ endpoint: job.endpoint, keys: { p256dh: job.p256dh!, auth: job.auth_key! } })
          .pushTextMessage(buildPushMessage(job), {
            ttl: job.ttl,
            urgency: job.topic === 'call_waiting' ? Urgency.High : Urgency.Normal,
          })
      );
    } catch (err) {
      if (err instanceof PushMessageError && [404, 410].includes(err.response.status)) {
        await finish(job, 'gone');
        return;
      }
      const reason = err instanceof PushMessageError ? err.response.status : (err as Error).name;
      console.warn('[send-push] not sent:', reason);
      await finish(job, 'failed');
      return;
    }
    await finish(job, 'sent');
  }

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data, error } = await supabase.rpc('claim_push_jobs', { p_limit: BATCH });
    if (error) {
      console.error('[send-push] could not read the queue:', error.code);
      return json({ error: 'Queue unavailable', sent, gone, failed }, 500);
    }
    const jobs = (data ?? []) as PushJob[];
    await sendPhones(jobs.filter((job) => isPhone(job.endpoint)));
    const browsers = jobs.filter((job) => !isPhone(job.endpoint));
    for (let i = 0; i < browsers.length; i += 20) {
      await Promise.all(browsers.slice(i, i + 20).map(sendBrowser));
    }
    if (jobs.length < BATCH) break;
  }

  return json({ sent, gone, failed });
});
