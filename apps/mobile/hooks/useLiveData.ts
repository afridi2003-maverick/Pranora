import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { TypedSupabaseClient } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { useSession } from './useSession';

export interface LiveState {
  status: 'loading' | 'ready' | 'error';
  /** True while the person pulls down to refresh. */
  refreshing: boolean;
  /** Starts again with the loading state, for the button after an error. */
  retry: () => void;
  refresh: () => void;
  /** Sends a change and loads the new data. Gives a message to show when it failed. */
  save: (change: (client: TypedSupabaseClient) => Promise<{ error?: string } | void>) => Promise<{ error?: string }>;
}

interface LiveDataOptions<T> {
  /** Shown while loading and after an error. */
  empty: T;
  /** Shown only when no Supabase project is set up. */
  sample: T;
  /** Load again when any of these change. */
  deps?: DependencyList;
}

/**
 * Loads the signed-in person's data, and again when they come back to the screen.
 * A failed request stays an error; it is never replaced by samples.
 */
export function useLiveData<T>(
  load: (client: TypedSupabaseClient) => Promise<T>,
  { empty, sample, deps = [] }: LiveDataOptions<T>
): [T, LiveState] {
  const { supabase, user, isLoading } = useSession();
  const { t } = useLocale();
  const [data, setData] = useState<T>(empty);
  const [status, setStatus] = useState<LiveState['status']>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef({ load, empty, sample });
  latest.current = { load, empty, sample };
  const lastRequest = useRef(0);
  const isLoaded = useRef(false);

  const userId = user?.id;

  /** Quiet: keep what is on the screen until the new data is here. */
  const run = async (quiet: boolean): Promise<boolean> => {
    const request = ++lastRequest.current;
    const isLatest = () => request === lastRequest.current;
    if (!quiet) {
      isLoaded.current = false;
      setData(latest.current.empty);
      setStatus('loading');
    }
    if (isLoading || (supabase && !userId)) return true;
    try {
      const result = supabase ? await latest.current.load(supabase) : latest.current.sample;
      if (!isLatest()) return true;
      isLoaded.current = true;
      setData(result);
      setStatus('ready');
      return true;
    } catch {
      if (!isLatest()) return true;
      if (!quiet) setStatus('error');
      return false;
    }
  };
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    void runRef.current(false);
    return () => {
      lastRequest.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, userId, isLoading, ...deps]);

  useFocusEffect(
    useCallback(() => {
      if (isLoaded.current) void runRef.current(true);
    }, [])
  );

  const retry = useCallback(() => void runRef.current(false), []);

  const refresh = async () => {
    setRefreshing(true);
    const worked = await runRef.current(true);
    setRefreshing(false);
    if (!worked) Alert.alert(t('common:load.failed'));
  };

  const save: LiveState['save'] = async (change) => {
    let failed = !supabase; // samples cannot be changed
    if (supabase) {
      try {
        failed = Boolean((await change(supabase))?.error);
      } catch {
        failed = true;
      }
      await runRef.current(true);
    }
    return failed ? { error: t('common:load.actionFailed') } : {};
  };

  return [data, { status, refreshing, retry, refresh: () => void refresh(), save }];
}
