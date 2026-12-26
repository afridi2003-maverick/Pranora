'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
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
import { isAdminRole } from '../lib/adminRoles';
import { saveDashboardChoice } from '../lib/dashboardRoles';
import { forgetPushOnSignOut } from '../lib/push';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '../lib/supabase';

export interface SessionUser {
  id: string;
  phone?: string | null;
  email?: string | null;
}

export const isDemoLoginEnabled =
  process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === 'true';

const DEMO_STORAGE_KEY = 'pranora-demo-session';

/** What each demo holds in the database: its role, and the business it owns, if any. */
const DEMO_ROLES = {
  consumer: { role: null, providerTypes: [] },
  doctor: { role: 'vet', providerTypes: [] },
  vendor: { role: 'provider', providerTypes: ['pet_shop'] },
  rescuer: { role: 'rescuer', providerTypes: [] },
  admin: { role: 'admin', providerTypes: [] },
  superadmin: { role: 'superadmin', providerTypes: [] },
} as const;

export type DemoRole = keyof typeof DEMO_ROLES;

/** In the order the login page shows them. */
export const DEMO_ROLE_LIST = Object.keys(DEMO_ROLES) as DemoRole[];

/** Demo people have no access token, so whatever role they show, the server refuses them. */
function createDemo(role: DemoRole) {
  const id = role === 'consumer' ? 'demo-user-pranora' : `demo-${role}-pranora`;
  const since = '2026-01-01T00:00:00.000Z';
  const profile: ProfileRow = {
    id,
    full_name: 'ডেমো ব্যবহারকারী',
    phone: '+8801700000000',
    email: null,
    email_verified: true,
    email_verified_at: since,
    avatar_url: null,
    locale: 'bn',
    district_id: 18,
    push_token: null,
    sms_opt_in: false,
    created_at: since,
    updated_at: since,
  };
  const { role: extraRole, providerTypes } = DEMO_ROLES[role];
  const held = extraRole ? (['owner', extraRole] as const) : (['owner'] as const);
  const roles: UserRoleRecord[] = held.map((name) => ({
    user_id: id,
    role: name,
    status: 'verified',
    verified_by: null,
    verified_at: null,
    created_at: since,
  }));
  return {
    user: { id, phone: profile.phone, email: null } as SessionUser,
    profile,
    roles,
    providerTypes: [...providerTypes] as string[],
  };
}

/** The demo chosen in this browser tab, if any. */
function savedDemo(): DemoRole | null {
  if (!isDemoLoginEnabled || typeof window === 'undefined') return null;
  try {
    const saved = window.sessionStorage.getItem(DEMO_STORAGE_KEY);
    return DEMO_ROLE_LIST.find((role) => role === saved) ?? (saved ? 'consumer' : null);
  } catch {
    return null;
  }
}

export type RolesStatus = 'loading' | 'ready' | 'error';

export interface SessionContextValue {
  supabase: TypedSupabaseClient;
  user: SessionUser | null;
  profile: ProfileRow | null;
  roles: UserRoleRecord[];
  /** Types of the businesses this person owns, e.g. 'vet_clinic' or 'pet_shop'. */
  providerTypes: string[];
  /** Roles arrive a moment after the session. Never decide on access before this is 'ready'. */
  rolesStatus: RolesStatus;
  accessToken: string | null;
  isAdmin: boolean;
  isDemo: boolean;
  isDemoLoginEnabled: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  isConfigured: boolean;
  /** Real backend and not the demo account. Sample data must only appear when this is false. */
  isLive: boolean;
  /** Real backend, but nobody is signed in: actions must ask for sign-in, not pretend to work. */
  needsSignIn: boolean;
  refreshSession: () => Promise<void>;
  /** Opens the session returned by a successful login or OTP check. */
  startSession: (response: AuthApiResponse) => Promise<void>;
  signInDemo: (role?: DemoRole) => void;
  signOut: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

async function loadAccess(client: TypedSupabaseClient, userId: string) {
  const roles = await getUserRoles(client, userId);
  if (!roles.some((r) => r.role === 'provider')) return { roles, providerTypes: [] };

  const { data, error } = await client
    .from('providers')
    .select('type')
    .eq('owner_user_id', userId);
  if (error) throw error;
  return { roles, providerTypes: (data ?? []).map((p) => String(p.type)) };
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState<TypedSupabaseClient>(() => getSupabaseBrowserClient());
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [roles, setRoles] = useState<UserRoleRecord[]>([]);
  const [providerTypes, setProviderTypes] = useState<string[]>([]);
  const [rolesStatus, setRolesStatus] = useState<RolesStatus>('loading');
  /** The user whose roles are loaded, so refreshing a token does not blank the page. */
  const rolesOwner = useRef<string | null>(null);
  const currentUserId = useRef<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const configured = isSupabaseConfigured();

  const clearLocalSessionState = useCallback(() => {
    setUser(null);
    setProfile(null);
    setRoles([]);
    setProviderTypes([]);
    setRolesStatus('loading');
    rolesOwner.current = null;
    currentUserId.current = null;
    setAccessToken(null);
    setIsDemo(false);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
        window.sessionStorage.clear();
        const theme = window.localStorage.getItem('pranora-theme');
        const locale = window.localStorage.getItem('pranora-locale');
        Object.keys(window.localStorage).forEach((k) => {
          if (k.startsWith('sb-') || k.startsWith('pranora-cache-')) {
            window.localStorage.removeItem(k);
          }
        });
        if (theme) window.localStorage.setItem('pranora-theme', theme);
        if (locale) window.localStorage.setItem('pranora-locale', locale);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const showDemo = useCallback((role: DemoRole) => {
    const demo = createDemo(role);
    setUser(demo.user);
    setProfile(demo.profile);
    setRoles(demo.roles);
    setProviderTypes(demo.providerTypes);
    setRolesStatus('ready');
    setAccessToken(null);
    setIsDemo(true);
    setIsLoading(false);
  }, []);

  const signInDemo = useCallback(
    (role: DemoRole = 'consumer') => {
      if (!isDemoLoginEnabled) return;
      try {
        window.sessionStorage.setItem(DEMO_STORAGE_KEY, role);
      } catch {
        // The demo still opens; it only ends at the next reload
      }
      showDemo(role);
      saveDashboardChoice(createDemo(role).user.id, role);
    },
    [showDemo]
  );

  const loadUserDetails = useCallback(
    async (
      authUser: { id: string; phone?: string; email?: string } | null,
      token: string | null
    ) => {
      if (!authUser || !token) {
        clearLocalSessionState();
        return;
      }

      setUser({
        id: authUser.id,
        phone: authUser.phone ?? null,
        email: authUser.email ?? null,
      });
      setAccessToken(token);
      currentUserId.current = authUser.id;
      if (rolesOwner.current !== authUser.id) setRolesStatus('loading');

      try {
        const [prof, access] = await Promise.all([
          getProfile(supabase, authUser.id).catch(() => null),
          loadAccess(supabase, authUser.id).catch(() => null),
        ]);
        if (currentUserId.current !== authUser.id) return;
        setProfile(prof);
        if (access) {
          setRoles(access.roles);
          setProviderTypes(access.providerTypes);
          setRolesStatus('ready');
          rolesOwner.current = authUser.id;
        } else if (rolesOwner.current !== authUser.id) {
          setRoles([]);
          setProviderTypes([]);
          setRolesStatus('error');
        }
      } catch {
        // Keep auth user even if profile/roles fail temporarily
      }
    },
    [supabase, clearLocalSessionState]
  );

  // Local development without Supabase: the account comes from /api/auth/session
  const loadLocalAccount = useCallback(
    (account: AuthAccount | null | undefined) => {
      if (!account) {
        clearLocalSessionState();
        return;
      }
      setUser({ id: account.id, phone: account.phone, email: account.email });
      setProfile(accountToProfile(account));
      setRoles([{ user_id: account.id, role: account.role, status: 'verified' }]);
      setProviderTypes([]);
      setRolesStatus('ready');
      setIsDemo(false);
    },
    [clearLocalSessionState]
  );

  const startSession = useCallback(
    async (response: AuthApiResponse) => {
      if (response.session) {
        const { data, error } = await supabase.auth.setSession(response.session);
        if (error) throw error;
        await loadUserDetails(data.user, data.session?.access_token ?? null);
      } else {
        loadLocalAccount(response.user);
      }
    },
    [supabase, loadUserDetails, loadLocalAccount]
  );

  const handleSignOut = useCallback(async () => {
    try {
      if (configured) {
        if (!savedDemo()) await forgetPushOnSignOut(supabase);
        await apiSignOut(supabase);
      } else await createAuthApi().endSession();
    } finally {
      clearLocalSessionState();
    }
  }, [supabase, configured, clearLocalSessionState]);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const demo = savedDemo();
      if (demo) {
        showDemo(demo);
        return;
      }
      if (!configured) {
        loadLocalAccount((await createAuthApi().getSession()).user);
        return;
      }

      const { data, error } = await supabase.auth.getSession();
      const session = data.session;

      // Auto-logout if token expired or error
      if (
        error ||
        !session ||
        (session.expires_at && session.expires_at * 1000 < Date.now())
      ) {
        if (session) {
          await apiSignOut(supabase).catch(() => {});
        }
        clearLocalSessionState();
        return;
      }

      setIsDemo(false);
      await loadUserDetails(session.user, session.access_token);
    } catch {
      clearLocalSessionState();
    } finally {
      setIsLoading(false);
    }
  }, [supabase, configured, loadUserDetails, loadLocalAccount, clearLocalSessionState, showDemo]);

  useEffect(() => {
    void refreshSession();
    if (!configured) return;

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        if (!savedDemo()) {
          clearLocalSessionState();
        }
        setIsLoading(false);
        return;
      }
      setIsDemo(false);
      void loadUserDetails(session.user, session.access_token);
      setIsLoading(false);
    });

    return () => {
      subscription.subscription.unsubscribe();
    };
  }, [supabase, configured, refreshSession, loadUserDetails, clearLocalSessionState]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      if (isDemo && /^\/api\/(admin|superadmin)\//.test(input)) {
        const { demoAdminResponse } = await import('../lib/demoAdmin');
        return demoAdminResponse(input, init);
      }
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token ?? accessToken;

      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(input, { ...init, headers });
      if (res.status === 401) {
        await handleSignOut();
      }
      return res;
    },
    [supabase, accessToken, handleSignOut, isDemo]
  );

  // True only for real admins. A demo of the admin pages never counts as one.
  const isAdmin =
    !isDemo && roles.some((r) => isAdminRole(r.role) && r.status === 'verified');

  return (
    <SessionContext.Provider
      value={{
        supabase,
        user,
        profile,
        roles,
        providerTypes,
        rolesStatus,
        accessToken,
        isAdmin,
        isDemo,
        isDemoLoginEnabled,
        isLoading,
        isAuthenticated: Boolean(user && (accessToken || isDemo || !configured)),
        isConfigured: configured,
        isLive: configured && !isDemo,
        needsSignIn: configured && !isDemo && !(user && accessToken),
        refreshSession,
        startSession,
        signInDemo,
        signOut: handleSignOut,
        authFetch,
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
