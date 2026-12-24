'use client';

import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import type { TypedSupabaseClient } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { useSession } from './useSession';

export type LiveStatus = 'loading' | 'ready' | 'error' | 'signedOut';

export interface LiveState {
  status: LiveStatus;
  reload: () => void;
}

interface LiveDataOptions<T> {
  /** Shown while loading, when signed out, and after an error. */
  empty: T;
  /** Shown only in the demo account or when no backend is set up. */
  sample: T | (() => T | Promise<T>);
  /** Reload when any of these change. */
  deps?: DependencyList;
  /** Set to false for data anyone can read. */
  requireAuth?: boolean;
}

/**
 * Loads real data, or sample data in demo mode. The two never mix: an empty or failed
 * live request stays empty or failed, and is never replaced by samples.
 */
export function useLiveData<T>(
  load: (client: TypedSupabaseClient) => Promise<T>,
  { empty, sample, deps = [], requireAuth = true }: LiveDataOptions<T>
): [T, React.Dispatch<React.SetStateAction<T>>, LiveState] {
  const { supabase, user, isLive, isLoading } = useSession();
  const { locale } = useLocale();
  // Samples are written in one language, so they change with it
  const sampleLocale = isLive ? null : locale;
  const [data, setData] = useState<T>(empty);
  const [status, setStatus] = useState<LiveStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ load, empty, sample });
  latest.current = { load, empty, sample };

  const userId = user?.id;

  useEffect(() => {
    if (isLoading) return;
    const now = latest.current;

    if (isLive && requireAuth && !userId) {
      setData(now.empty);
      setStatus('signedOut');
      return;
    }

    let active = true;
    setStatus('loading');
    const request = isLive
      ? now.load(supabase)
      : Promise.resolve(
          typeof now.sample === 'function' ? (now.sample as () => T | Promise<T>)() : now.sample
        );
    request
      .then((result) => {
        if (!active) return;
        setData(result);
        setStatus('ready');
      })
      .catch((err) => {
        if (!active) return;
        console.error('Could not load data', err);
        setData(latest.current.empty);
        setStatus('error');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, isLive, requireAuth, userId, supabase, attempt, sampleLocale, ...deps]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return [data, setData, { status, reload }];
}
