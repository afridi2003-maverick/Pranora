'use client';

import { useEffect, useRef } from 'react';
import type { LiveStatus } from './useLiveData';

/** Goes back a page when a later one is empty, as after answering the last item on it. */
export function useStepBack(
  status: LiveStatus,
  count: number,
  page: number,
  setPage: (page: number) => void
) {
  const latest = useRef(page);
  latest.current = page;

  // Not run again when only the page changes: the count still belongs to the old page then
  useEffect(() => {
    if (status === 'ready' && count === 0 && latest.current > 0) setPage(latest.current - 1);
  }, [status, count, setPage]);
}
