/**
 * send-push: empties push_queue.
 *
 * The database calls it after a notice is written and every minute for retries, with the
 * secret in x-push-secret. It never logs a title, an address of a device or a key.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  ApplicationServer,
  importVapidKeys,
  PushMessageError,
  Urgency,
} from 'jsr:@negrel/webpush@0.5.0';
import { buildPushMessage, type PushText } from './message.ts';

const BATCH = 100;
const MAX_ROUNDS = 5;
const SEND_TIMEOUT_MS = 10_000;

interface PushJob extends PushText {
  device_id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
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
  if (!vapidKeys || !contact) {
    console.error('[send-push] VAPID_KEYS or PUSH_CONTACT is not set');
    return json({ error: 'Not configured' }, 503);
  }

  const server = await ApplicationServer.new({
    contactInformation: contact,
    vapidKeys: await importVapidKeys(JSON.parse(vapidKeys)),
  });
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } }
  );

  let sent = 0;
  let gone = 0;
  let failed = 0;

  async function send(job: PushJob) {
    try {
      await withTimeout(
        server
          .subscribe({ endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth_key } })
          .pushTextMessage(buildPushMessage(job), {
            ttl: job.ttl,
            urgency: job.topic === 'call_waiting' ? Urgency.High : Urgency.Normal,
          })
      );
    } catch (err) {
      if (err instanceof PushMessageError && [404, 410].includes(err.response.status)) {
        // The person removed the permission or the browser. Its queue goes with it.
        await supabase.from('push_devices').delete().eq('id', job.device_id);
        gone++;
        return;
      }
      // Stays in the queue; claim_push_jobs has already booked the next try
      const reason = err instanceof PushMessageError ? err.response.status : (err as Error).name;
      console.warn('[send-push] not sent:', reason);
      failed++;
      return;
    }
    await supabase
      .from('push_queue')
      .delete()
      .eq('notification_id', job.notification_id)
      .eq('device_id', job.device_id);
    sent++;
  }

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data, error } = await supabase.rpc('claim_push_jobs', { p_limit: BATCH });
    if (error) {
      console.error('[send-push] could not read the queue:', error.code);
      return json({ error: 'Queue unavailable', sent, gone, failed }, 500);
    }
    const jobs = (data ?? []) as PushJob[];
    for (let i = 0; i < jobs.length; i += 20) {
      await Promise.all(jobs.slice(i, i + 20).map(send));
    }
    if (jobs.length < BATCH) break;
  }

  return json({ sent, gone, failed });
});
