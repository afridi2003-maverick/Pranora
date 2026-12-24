import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createSupabaseClient, resolvePublicSupabaseConfig, type TypedSupabaseClient } from '@pranora/api';

const { url, key, isConfigured } = resolvePublicSupabaseConfig();

/** Shared client that keeps the user signed in. Null when Supabase is not configured. */
export const supabase: TypedSupabaseClient | null = isConfigured
  ? createSupabaseClient(url, key, { storage: AsyncStorage, detectSessionInUrl: false })
  : null;
