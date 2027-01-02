import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Whether chats may be stored. The migration that keeps them private to their owner also adds
 * ai_call_line, so without that table admins can still read every chat.
 */
export async function areChatsPrivate(supabaseAdmin: SupabaseClient): Promise<boolean> {
  const { error } = await supabaseAdmin.from('ai_call_line').select('user_id').limit(1);
  // 42501: the table is there, but this key may not read it
  return !error || error.code === '42501';
}
