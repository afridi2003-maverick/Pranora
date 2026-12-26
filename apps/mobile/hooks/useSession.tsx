import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  accountToProfile,
  getProfile,
  getUserRoles,
  signOut as apiSignOut,
  type AuthAccount,
  type AuthApiResponse,
  type ProfileRow,
  type TypedSupabaseClient,
  type UserRoleRecord,
} from '@pranora/api';
import { authApi } from '../lib/auth-api';
import { forgetPushOnSignOut, refreshPush } from '../lib/push';
import { supabase } from '../lib/supabase';

interface SessionUser {
  id: string;
  phone?: string | null;
  email?: string | null;
}

interface SessionContextValue {
  /** Null when Supabase is not configured. */
  supabase: TypedSupabaseClient | null;
  user: SessionUser | null;
  profile: ProfileRow | null;
  roles: UserRoleRecord[];
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Opens the session returned by a successful login or OTP check. */
  startSession: (response: AuthApiResponse) => Promise<void>;
  signOut: () => Promise<void>;
  /** Call after a registration that gives the person a new role. */
  reloadRoles: () => Promise<void>;
}

/** Local development session token. Supabase keeps its own tokens. */
const TOKEN_KEY = 'pranora-session';

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [roles, setRoles] = useState<UserRoleRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadLocalAccount = useCallback((account: AuthAccount | null | undefined) => {
    setUser(account ? { id: account.id, phone: account.phone, email: account.email } : null);
    setProfile(account ? accountToProfile(account) : null);
    setRoles(account ? [{ user_id: account.id, role: account.role, status: 'verified' }] : []);
  }, []);

  const loadSupabaseUser = useCallback(
    async (authUser: SessionUser | null | undefined) => {
      if (!supabase || !authUser) {
        loadLocalAccount(null);
        return;
      }
      setUser({ id: authUser.id, phone: authUser.phone ?? null, email: authUser.email ?? null });
      const [nextProfile, nextRoles] = await Promise.all([
        getProfile(supabase, authUser.id).catch(() => null),
        getUserRoles(supabase, authUser.id).catch(() => []),
      ]);
      setProfile(nextProfile);
      setRoles(nextRoles);
    },
    [loadLocalAccount]
  );

  useEffect(() => {
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        // Supabase deadlocks if its client is awaited inside this callback
        setTimeout(() => void loadSupabaseUser(session?.user).finally(() => setIsLoading(false)), 0);
      });
      return () => data.subscription.unsubscribe();
    }

    AsyncStorage.getItem(TOKEN_KEY)
      .then(async (token) => token && loadLocalAccount((await authApi(token).getSession()).user))
      .catch(() => undefined)
      .finally(() => setIsLoading(false));
    return undefined;
  }, [loadLocalAccount, loadSupabaseUser]);

  const startSession = useCallback(
    async (response: AuthApiResponse) => {
      if (supabase && response.session) {
        const { data, error } = await supabase.auth.setSession(response.session);
        if (error) throw error;
        await loadSupabaseUser(data.user);
        return;
      }
      if (response.token) await AsyncStorage.setItem(TOKEN_KEY, response.token);
      loadLocalAccount(response.user);
    },
    [loadLocalAccount, loadSupabaseUser]
  );

  const signOut = useCallback(async () => {
    try {
      if (supabase) {
        await forgetPushOnSignOut(supabase);
        await apiSignOut(supabase);
      } else {
        const token = await AsyncStorage.getItem(TOKEN_KEY);
        await AsyncStorage.removeItem(TOKEN_KEY);
        await authApi(token).endSession();
      }
    } catch {
      // Signed out on this device even when the server cannot be reached
    } finally {
      loadLocalAccount(null);
    }
  }, [loadLocalAccount]);

  const userId = user?.id;
  useEffect(() => {
    if (supabase && userId) void refreshPush(supabase).catch(() => undefined);
  }, [userId]);
  const reloadRoles = useCallback(async () => {
    if (!supabase || !userId) return;
    // Keeps the roles that are known when this fails
    await getUserRoles(supabase, userId).then(setRoles).catch(() => undefined);
  }, [userId]);

  const value = useMemo(
    () => ({ supabase, user, profile, roles, isLoading, isAuthenticated: Boolean(user), startSession, signOut, reloadRoles }),
    [user, profile, roles, isLoading, startSession, signOut, reloadRoles]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}
