'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  accountToProfile,
  createAuthApi,
  getProfile,
  getUserRoles,
  signOut as apiSignOut,
  type AuthAccount,
  type AuthApiResponse,
  type ProfileRow,
  type TypedSupabaseClient,
  type UserRoleRecord,
} from '@pranora/api';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '../lib/supabase';

export interface SessionUser {
  id: string;
  phone?: string | null;
  email?: string | null;
}

export interface SessionContextValue {
  supabase: TypedSupabaseClient;
  user: SessionUser | null;
  profile: ProfileRow | null;
  roles: UserRoleRecord[];
  isLoading: boolean;
  isAuthenticated: boolean;
  isConfigured: boolean;
  refreshSession: () => Promise<void>;
  /** Opens the session returned by a successful login or OTP check. */
  startSession: (response: AuthApiResponse) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState<TypedSupabaseClient>(() => getSupabaseBrowserClient());
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [roles, setRoles] = useState<UserRoleRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const configured = isSupabaseConfigured();

  const loadUserDetails = useCallback(
    async (authUser: { id: string; phone?: string; email?: string } | null) => {
      if (!authUser) {
        setUser(null);
        setProfile(null);
        setRoles([]);
        return;
      }

      setUser({
        id: authUser.id,
        phone: authUser.phone ?? null,
        email: authUser.email ?? null,
      });

      try {
        const [prof, userRoles] = await Promise.all([
          getProfile(supabase, authUser.id).catch(() => null),
          getUserRoles(supabase, authUser.id).catch(() => []),
        ]);
        setProfile(prof);
        setRoles(userRoles);
      } catch {
        // Keep auth user even if profile/roles fail when offline/unseeded
      }
    },
    [supabase]
  );

  // Local development without Supabase: the account comes from /api/auth/session
  const loadLocalAccount = useCallback((account: AuthAccount | null | undefined) => {
    setUser(account ? { id: account.id, phone: account.phone, email: account.email } : null);
    setProfile(account ? accountToProfile(account) : null);
    setRoles(account ? [{ user_id: account.id, role: account.role, status: 'verified' }] : []);
  }, []);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      if (!configured) {
        loadLocalAccount((await createAuthApi().getSession()).user);
        return;
      }
      const { data } = await supabase.auth.getSession();
      await loadUserDetails(data.session?.user ?? null);
    } catch {
      setUser(null);
      setProfile(null);
      setRoles([]);
    } finally {
      setIsLoading(false);
    }
  }, [supabase, configured, loadUserDetails, loadLocalAccount]);

  const startSession = useCallback(
    async (response: AuthApiResponse) => {
      if (response.session) {
        const { data, error } = await supabase.auth.setSession(response.session);
        if (error) throw error;
        await loadUserDetails(data.user);
      } else {
        loadLocalAccount(response.user);
      }
    },
    [supabase, loadUserDetails, loadLocalAccount]
  );

  useEffect(() => {
    void refreshSession();
    if (!configured) return;

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadUserDetails(session?.user ?? null);
      setIsLoading(false);
    });

    return () => {
      subscription.subscription.unsubscribe();
    };
  }, [supabase, configured, refreshSession, loadUserDetails]);

  const handleSignOut = useCallback(async () => {
    try {
      if (configured) await apiSignOut(supabase);
      else await createAuthApi().endSession();
    } finally {
      setUser(null);
      setProfile(null);
      setRoles([]);
    }
  }, [supabase, configured]);

  return (
    <SessionContext.Provider
      value={{
        supabase,
        user,
        profile,
        roles,
        isLoading,
        isAuthenticated: Boolean(user),
        isConfigured: configured,
        refreshSession,
        startSession,
        signOut: handleSignOut,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return ctx;
}
