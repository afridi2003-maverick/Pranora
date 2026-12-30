import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { usePathname } from 'expo-router';
import { getUnreadNotificationCount } from '@pranora/api';
import { DEFAULT_SETTINGS, isScreenOpen, readSettings, type AppSettings } from '../lib/appSettings';
import { apiBaseUrl } from '../lib/auth-api';
import { SAMPLE_NOTIFICATIONS } from '../lib/samples';
import { useCanUseAssistant } from './useDashboardAccess';
import { useSession } from './useSession';

/** Moving between screens asks again after this long. */
const FRESH_MS = 60_000;

const AI_SCREENS = ['/assistant', '/offline-ai'];

interface AppStatus {
  settings: AppSettings;
  /** Unread notifications, for the bell. */
  unread: number;
  /** False for a screen an admin has switched off, and for the AI when the person may not use it. */
  isOpen: (route: string) => boolean;
}

const AppStatusContext = createContext<AppStatus>({
  settings: DEFAULT_SETTINGS,
  unread: 0,
  isOpen: () => true,
});

/** What every screen needs to know: the admin's switches and the unread count. */
export function AppStatusProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { supabase, user } = useSession();
  const userId = user?.id;
  const canUseAssistant = useCanUseAssistant();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [unread, setUnread] = useState(0);
  const settingsAt = useRef(0);
  const unreadAt = useRef(0);
  const lastPath = useRef(pathname);
  const currentUser = useRef(userId);
  currentUser.current = userId;

  const loadSettings = useCallback(async () => {
    if (Date.now() - settingsAt.current < FRESH_MS) return;
    settingsAt.current = Date.now();
    try {
      const response = await fetch(`${apiBaseUrl()}/api/settings`);
      if (response.ok) setSettings(readSettings(await response.json()));
    } catch {
      // Without an answer the app stays as it is
    }
  }, []);

  const loadUnread = useCallback(async () => {
    if (!userId || Date.now() - unreadAt.current < FRESH_MS) return;
    unreadAt.current = Date.now();
    try {
      const count = supabase
        ? await getUnreadNotificationCount(supabase, userId)
        : SAMPLE_NOTIFICATIONS.filter((item) => !item.isRead).length;
      if (currentUser.current === userId) setUnread(count);
    } catch {
      // Keeps the last known number
    }
  }, [supabase, userId]);

  useEffect(() => {
    unreadAt.current = 0;
    setUnread(0);
    void loadUnread();
  }, [loadUnread]);

  useEffect(() => {
    // The person has just read some of them
    if (lastPath.current === '/notifications') unreadAt.current = 0;
    lastPath.current = pathname;
    void loadSettings();
    void loadUnread();
  }, [pathname, loadSettings, loadUnread]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void loadSettings();
      void loadUnread();
    });
    return () => listener.remove();
  }, [loadSettings, loadUnread]);

  const value = useMemo(
    () => ({
      settings,
      unread,
      isOpen: (route: string) => {
        const path = route.replace(/\?.*$/, '');
        return (canUseAssistant || !AI_SCREENS.includes(path)) && isScreenOpen(path, settings.feature_flags);
      },
    }),
    [settings, unread, canUseAssistant]
  );
  return <AppStatusContext.Provider value={value}>{children}</AppStatusContext.Provider>;
}

export const useAppStatus = () => useContext(AppStatusContext);
