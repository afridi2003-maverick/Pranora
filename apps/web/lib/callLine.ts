import type { SupabaseClient } from '@supabase/supabase-js';

/** Google's free plan allows five calls at a time. */
export const CALL_PLACES = 5;
/** Time to allow the microphone and connect, once it is someone's turn. */
export const SECONDS_TO_START = 60;
/** The five minutes of a call and the time to connect it. */
export const SECONDS_OF_CALL = 345;

/** The person's number in the line, or 0 when they hold a place and may call. */
export async function takeCallTurn(
  supabaseAdmin: SupabaseClient,
  userId: string,
  starts: boolean
): Promise<number> {
  const { data, error } = await supabaseAdmin.rpc('take_ai_call_turn', {
    p_user_id: userId,
    p_places: CALL_PLACES,
    p_hold_seconds: starts ? SECONDS_OF_CALL : SECONDS_TO_START,
    p_starts: starts,
  });
  // The database does not have the line yet: calls go on without it, and Google's own limit holds
  if (error?.code === 'PGRST202') return 0;
  if (error) throw new Error(`call line: ${error.message}`);
  return Number(data);
}

export async function leaveCallLine(supabaseAdmin: SupabaseClient, userId: string): Promise<void> {
  const { error } = await supabaseAdmin.rpc('leave_ai_call_line', { p_user_id: userId });
  if (error && error.code !== 'PGRST202')
    console.error('[call line] could not leave', error.message);
}
