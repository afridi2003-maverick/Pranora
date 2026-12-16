import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@pranora/types';

export type TypedSupabaseClient = SupabaseClient<Database>;

const LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321';

function readEnv(name: string): string | undefined {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  const value = proc?.env?.[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

function isPlaceholderUrl(url: string | undefined): boolean {
  if (!url) return true;
  const normalized = url.toLowerCase();
  return (
    normalized.includes('placeholder.supabase.co') ||
    normalized.includes('example.supabase.co')
  );
}

function isPlaceholderKey(key: string | undefined): boolean {
  if (!key) return true;
  return (
    key.includes('dummy_anon_key') ||
    key === 'placeholder' ||
    key.endsWith('.placeholder')
  );
}

/**
 * Resolves the public Supabase URL + anon key.
 * Placeholder arguments (used by some feature screens) are replaced with
 * NEXT_PUBLIC_* / EXPO_PUBLIC_* env values so every client hits the same API.
 */
export function resolvePublicSupabaseConfig(
  supabaseUrl?: string,
  supabaseKey?: string
): { url: string; key: string; isConfigured: boolean } {
  const envUrl =
    readEnv('NEXT_PUBLIC_SUPABASE_URL') ?? readEnv('EXPO_PUBLIC_SUPABASE_URL');
  const envKey =
    readEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ??
    readEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY');

  const url = isPlaceholderUrl(supabaseUrl)
    ? envUrl ?? LOCAL_SUPABASE_URL
    : supabaseUrl!;
  const key = isPlaceholderKey(supabaseKey) ? envKey ?? '' : supabaseKey!;

  return {
    url,
    key,
    isConfigured: Boolean(envUrl && envKey && !isPlaceholderKey(envKey)),
  };
}

export function createSupabaseClient(
  supabaseUrl: string,
  supabaseKey: string
): TypedSupabaseClient {
  const { url, key } = resolvePublicSupabaseConfig(supabaseUrl, supabaseKey);
  return createClient<Database>(url, key || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy_anon_key', {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}
