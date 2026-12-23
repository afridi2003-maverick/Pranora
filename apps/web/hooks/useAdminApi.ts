'use client';

import type { DependencyList } from 'react';
import { useLiveData, type LiveState } from './useLiveData';
import { useSession } from './useSession';

/** Reads one of our own API routes with the signed-in user's token. */
export function useAdminApi<T>(url: string, empty: T, deps: DependencyList = []): [T, LiveState] {
  const { authFetch } = useSession();
  const [data, , state] = useLiveData<T>(
    async () => {
      const res = await authFetch(url);
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      return res.json();
    },
    { empty, sample: empty, deps: [url, ...deps] }
  );
  return [data, state];
}
