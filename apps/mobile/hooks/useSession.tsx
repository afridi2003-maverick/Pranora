import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
import { endActiveCall } from '../lib/activeCall';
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
  /** Types of the businesses this person owns, such as 'vet_clinic' or 'pet_shop'. */
  providerTypes: string[];
  /** Roles arrive a moment after the session. Decide on a dashboard only when this is 'ready'. */
  rolesStatus: RolesStatus;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Opens the session returned by a successful login or OTP check. */
  startSession: (response: AuthApiResponse) => Promise<void>;
  signOut: () => Promise<void>;
  /** Call after a registration that gives the person a new role. */
  reloadRoles: () => Promise<void>;
  /** After the person changed their own name or photo. */
  reloadProfile: () => Promise<void>;
}

type RolesStatus = 'loading' | 'ready' | 'error';

async function loadAccess(client: TypedSupabaseClient, userId: string) {
  const roles = await getUserRoles(client, userId);
  if (!roles.some((r) => r.role === 'provider')) return { roles, providerTypes: [] };
  const { data, error } = await client.from('providers').select('type').eq('owner_user_id', userId);
  if (error) throw error;
  return { roles, providerTypes: (data ?? []).map((p) => String(p.type)) };
}

/** Local development session token. Supabase keeps its own tokens. */
const TOKEN_KEY = 'pranora-session';

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [roles, setRoles] = useState<UserRoleRecord[]>([]);
  const [providerTypes, setProviderTypes] = useState<string[]>([]);
  const [rolesStatus, setRolesStatus] = useState<RolesStatus>('loading');
  const [isLoading, setIsLoading] = useState(true);
  const currentUser = useRef<string | null>(null);
  /** Whose roles are loaded. A failed refresh keeps them. */
  const rolesOwner = useRef<string | null>(null);

  const loadLocalAccount = useCallback((account: AuthAccount | null | undefined) => {
    currentUser.current = account?.id ?? null;
    rolesOwner.current = null;
    setProviderTypes([]);
    setRolesStatus(account ? 'ready' : 'loading');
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
      const client = supabase;
      currentUser.current = authUser.id;
      if (rolesOwner.current !== authUser.id) setRolesStatus('loading');
      setUser({ id: authUser.id, phone: authUser.phone ?? null, email: authUser.email ?? null });
      const [nextProfile, access] = await Promise.all([
        getProfile(client, authUser.id).catch(() => null),
        loadAccess(client, authUser.id).catch(() => null),
      ]);
      if (currentUser.current !== authUser.id) return;
      setProfile((known) => nextProfile ?? (known?.id === authUser.id ? known : null));
      if (access) {
        rolesOwner.current = authUser.id;
        setRoles(access.roles);
        setProviderTypes(access.providerTypes);
        setRolesStatus('ready');
      } else if (rolesOwner.current !== authUser.id) {
        setRoles([]);
        setProviderTypes([]);
        setRolesStatus('error');
      }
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
        await endActiveCall();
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
    const access = await loadAccess(supabase, userId).catch(() => null);
    if (!access || currentUser.current !== userId) return;
    rolesOwner.current = userId;
    setRoles(access.roles);
    setProviderTypes(access.providerTypes);
    setRolesStatus('ready');
  }, [userId]);

  const reloadProfile = useCallback(async () => {
    if (!supabase || !userId) return;
    const next = await getProfile(supabase, userId).catch(() => null);
    if (next && currentUser.current === userId) setProfile(next);
  }, [userId]);

  const value = useMemo(
    () => ({
      supabase,
      user,
      profile,
      roles,
      providerTypes,
      rolesStatus,
      isLoading,
      isAuthenticated: Boolean(user),
      startSession,
      signOut,
      reloadRoles,
      reloadProfile,
    }),
    [user, profile, roles, providerTypes, rolesStatus, isLoading, startSession, signOut, reloadRoles, reloadProfile]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}
