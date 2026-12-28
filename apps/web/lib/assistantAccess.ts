import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_FEATURE_FLAGS, readSetting, type FeatureFlags } from './appSettings.ts';

/** The admin's AI switch. When it cannot be read the AI stays off, because every answer costs money. */
export async function isAssistantSwitchedOn(supabaseAdmin: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('app_settings')
    .select('value')
    .eq('key', 'feature_flags')
    .maybeSingle();
  if (error) {
    console.error('[assistant] could not read the AI switch', error.message);
    return false;
  }
  const flags = (data && readSetting('feature_flags', data.value)) as FeatureFlags | null;
  return (flags ?? DEFAULT_FEATURE_FLAGS).ai_vet;
}

/** False for blocked and suspended accounts, whose session can still be running. */
export async function isAccountActive(supabaseAdmin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('account_status, is_blocked')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.error('[assistant] could not read the account', error.message);
    return false;
  }
  return data?.account_status === 'active' && !data.is_blocked;
}
