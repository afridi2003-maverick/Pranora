import {
  createSupabaseClient,
  resolvePublicSupabaseConfig,
  type TypedSupabaseClient,
} from '@pranora/api';

let browserClient: TypedSupabaseClient | null = null;

/**
 * Returns true when real (non-placeholder) Supabase credentials are configured.
 */
export function isSupabaseConfigured(): boolean {
  return resolvePublicSupabaseConfig().isConfigured;
}

/**
 * Browser-safe Supabase client singleton.
 * Always uses NEXT_PUBLIC_SUPABASE_URL / ANON_KEY from env.
 */
export function getSupabaseBrowserClient(): TypedSupabaseClient {
  if (!browserClient) {
    const { url, key } = resolvePublicSupabaseConfig();
    browserClient = createSupabaseClient(url, key);
  }
  return browserClient;
}
