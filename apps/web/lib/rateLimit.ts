import crypto from 'node:crypto';
import { checkRateLimit, getSupabaseAdminClient } from './adminAuth';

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
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'local';
  const key = `${scope}:${crypto.createHmac('sha256', secret).update(who).digest('hex')}`;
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
