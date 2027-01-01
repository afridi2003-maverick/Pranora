import crypto from 'node:crypto';
import { checkRateLimit, getSupabaseAdminClient } from './adminAuth';

function slotKey(scope: string, who: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'local';
  return `${scope}:${crypto.createHmac('sha256', secret).update(who).digest('hex')}`;
}

/**
 * Seconds the caller must wait, or 0 when allowed. The count lives in the database so every
 * server instance shares it; without a database it falls back to this instance's memory.
 */
export async function takeRequestSlot(
  scope: string,
  who: string,
  limit: number,
  windowSeconds: number
): Promise<number> {
  const key = slotKey(scope, who);
  try {
    const { data, error } = await getSupabaseAdminClient().rpc('take_request_slot', {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) throw error;
    return Number(data) || 0;
  } catch (err) {
    console.error('[limits] using in-memory limits', err instanceof Error ? err.message : err);
    return checkRateLimit(key, limit, windowSeconds * 1000).retryAfterSec;
  }
}

/** True when no slot is left, without taking one. When this cannot be read, takeRequestSlot still decides. */
export async function isSlotUsedUp(scope: string, who: string, limit: number): Promise<boolean> {
  const { data, error } = await getSupabaseAdminClient()
    .from('request_limits')
    .select('hits')
    .eq('key', slotKey(scope, who))
    .gt('resets_at', new Date().toISOString())
    .maybeSingle();
  if (error) console.error('[limits] could not read a limit', error.message);
  return (data?.hits ?? 0) >= limit;
}

/** Forgets what was taken, for something that did not work out. Only for a limit of one. */
export async function giveSlotBack(scope: string, who: string): Promise<void> {
  const { error } = await getSupabaseAdminClient()
    .from('request_limits')
    .delete()
    .eq('key', slotKey(scope, who));
  if (error) console.error('[limits] could not give a slot back', error.message);
}
