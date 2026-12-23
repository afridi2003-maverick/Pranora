'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getProfile,
  getUserRoles,
  signOut as apiSignOut,
  type ProfileRow,
  type TypedSupabaseClient,
  type UserRoleRecord,
} from '@pranora/api';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '../lib/supabase';

export interface SessionUser {
  id: string;
  phone?: string | null;
  email?: string | null;
  fullName?: string | null;
  role?: 'user' | 'admin';
  emailVerified?: boolean;
}

export interface SessionContextValue {
  supabase: TypedSupabaseClient;
  user: SessionUser | null;
  profile: ProfileRow | null;
  roles: UserRoleRecord[];
  isAdmin: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  isConfigured: boolean;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function clearClientAuthCaches() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.clear();
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k !== 'pranora-theme' && k !== 'pranora-locale') {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState<TypedSupabaseClient>(() => getSupabaseBrowserClient());
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [roles, setRoles] = useState<UserRoleRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const configured = isSupabaseConfigured();

  const loadSupabaseDetails = useCallback(
    async (authUser: { id: string; phone?: string; email?: string } | null) => {
      if (!authUser) return;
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
        // Keep auth user even if profile lookup fails
      }
    },
    [supabase]
  );

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      // 1. Check HttpOnly JWT session cookie from /api/auth/session
      const resp = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store',
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          authenticated?: boolean;
          user?: {
            id: string;
            fullName?: string | null;
            email?: string | null;
            phone?: string | null;
            emailVerified?: boolean;
            role?: 'user' | 'admin';
            roles?: string[];
          };
        };

        if (data.authenticated && data.user) {
          const u = data.user;
          setUser({
            id: u.id,
            fullName: u.fullName ?? null,
            email: u.email ?? null,
            phone: u.phone ?? null,
            role: u.role ?? 'user',
            emailVerified: Boolean(u.emailVerified),
          });
          setProfile({
            id: u.id,
            full_name: u.fullName ?? null,
            phone: u.phone ?? null,
            email: u.email ?? null,
            email_verified: Boolean(u.emailVerified),
            email_verified_at: null,
            avatar_url: null,
            locale: 'bn',
            district_id: null,
            push_token: null,
            sms_opt_in: true,
            is_blocked: false,
            account_status: 'active',
            suspended_reason: null,
            blocked_at: null,
            last_active_at: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          const mappedRoles: UserRoleRecord[] = (
            u.roles && u.roles.length > 0
              ? u.roles
              : [u.role === 'admin' ? 'admin' : 'owner']
          ).map((r) => ({
            user_id: u.id,
            role: (r === 'user' ? 'owner' : r) as UserRoleRecord['role'],
            status: 'verified',
          }));
          setRoles(mappedRoles);
          return;
        }
      }

      // 2. Fallback to live Supabase browser session if configured
      if (configured) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          await loadSupabaseDetails(data.session.user);
          return;
        }
      }

      setUser(null);
      setProfile(null);
      setRoles([]);
    } catch {
      setUser(null);
      setProfile(null);
      setRoles([]);
    } finally {
      setIsLoading(false);
    }
  }, [configured, supabase, loadSupabaseDetails]);

  useEffect(() => {
    void refreshSession();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        void loadSupabaseDetails(session.user);
      }
    });

    // Periodic token expiry check (auto-logout if session expires while open)
    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/auth/session', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (res.status === 401) {
          setUser((prev) => {
            if (prev) {
              clearClientAuthCaches();
              setProfile(null);
              setRoles([]);
              if (
                typeof window !== 'undefined' &&
                !window.location.pathname.includes('/login') &&
                !window.location.pathname.includes('/register') &&
                !window.location.pathname.includes('/forgot-password')
              ) {
                const seg = window.location.pathname.split('/')[1];
                const locale = seg === 'en' ? 'en' : 'bn';
                window.location.href = `/${locale}/login`;
              }
            }
            return null;
          });
        }
      } catch {
        // Ignore transient network failures during background poll
      }
    }, 60_000);

    return () => {
      subscription.subscription.unsubscribe();
      clearInterval(interval);
    };
  }, [supabase, refreshSession, loadSupabaseDetails]);

  const handleSignOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
      if (configured) {
        await apiSignOut(supabase).catch(() => {});
      }
    } finally {
      clearClientAuthCaches();
      setUser(null);
      setProfile(null);
      setRoles([]);
    }
  }, [configured, supabase]);

  const isAdmin =
    user?.role === 'admin' ||
    roles.some((r) => r.role === 'admin' && r.status === 'verified');

  return (
    <SessionContext.Provider
      value={{
        supabase,
        user,
        profile,
        roles,
        isAdmin,
        isLoading,
        isAuthenticated: Boolean(user),
        isConfigured: configured,
        refreshSession,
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
    throw new Error('useSession must be used inside a SessionProvider');
  }
  return ctx;
}
