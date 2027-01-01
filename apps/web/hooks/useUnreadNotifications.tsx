'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getUnreadNotificationCount } from '@pranora/api';
import { useSession } from './useSession';

/** As many as the sample list on the notifications page has. */
const DEMO_UNREAD = 2;

interface UnreadNotifications {
  unread: number;
  /** Asks the database again. */
  reload: () => void;
  /** Adds to the number at once, before the database has answered. Negative when some were read. */
  adjust: (difference: number) => void;
}

const UnreadContext = createContext<UnreadNotifications>({
  unread: 0,
  reload: () => {},
  adjust: () => {},
});

/** Keeps one number for the bell, the bottom bar and the note on the dashboard. */
export function UnreadNotificationsProvider({ children }: { children: React.ReactNode }) {
  const { supabase, user, isLive } = useSession();
  const pathname = usePathname();
  const userId = user?.id;
  const [unread, setUnread] = useState(0);
  /** Only the newest answer counts, and never one for the person before. */
  const latest = useRef(0);

  const reload = useCallback(() => {
    const request = ++latest.current;
    if (!userId) return setUnread(0);
    if (!isLive) return setUnread(DEMO_UNREAD);
    getUnreadNotificationCount(supabase, userId)
      .then((count) => request === latest.current && setUnread(count))
      // Keeps the last known number
      .catch(() => {});
  }, [supabase, userId, isLive]);

  const adjust = useCallback((difference: number) => {
    latest.current += 1;
    setUnread((count) => Math.max(0, count + difference));
  }, []);

  useEffect(() => setUnread(0), [userId]);
  useEffect(() => reload(), [reload, pathname]);
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reload]);

  const value = useMemo(() => ({ unread, reload, adjust }), [unread, reload, adjust]);
  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

export const useUnreadNotifications = () => useContext(UnreadContext);
