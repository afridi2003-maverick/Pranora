import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createSupabaseClient, resolvePublicSupabaseConfig, type TypedSupabaseClient } from '@pranora/api';

const { url, key, isConfigured } = resolvePublicSupabaseConfig();

/**
 * Version 1 of the Realtime protocol sends plain text. Version 2 needs TextDecoder, which the
 * app's JavaScript engine does not have, so no message of a call would arrive.
 */
const REALTIME = { vsn: '1.0.0' };

/** Shared client that keeps the user signed in. Null when Supabase is not configured. */
export const supabase: TypedSupabaseClient | null = isConfigured
  ? createSupabaseClient(url, key, { storage: AsyncStorage, detectSessionInUrl: false }, REALTIME)
  : null;
