import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'pranora_secure_jwt';
const USER_KEY = 'pranora_secure_user';

export interface MobileAuthUser {
  id: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  role: 'user' | 'admin';
  roles: string[];
  emailVerified?: boolean;
}

interface MobileSessionContextValue {
  token: string | null;
  user: MobileAuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  apiBaseUrl: string;
  signInWithToken: (token: string, user: MobileAuthUser) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const MobileSessionContext = createContext<MobileSessionContextValue | null>(null);

function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  return Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
}

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore secure store errors
  }
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore secure store errors
  }
}

export function MobileSessionProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<MobileAuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const apiBaseUrl = resolveApiBaseUrl();

  const clearSession = useCallback(async () => {
    await Promise.all([secureDelete(TOKEN_KEY), secureDelete(USER_KEY)]);
    setToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const storedToken = await secureGet(TOKEN_KEY);
      if (!storedToken) {
        setToken(null);
        setUser(null);
        return;
      }

      // Verify token against backend /api/auth/session
      const resp = await fetch(`${apiBaseUrl}/api/auth/session`, {
        headers: { Authorization: `Bearer ${storedToken}` },
      });

      if (resp.status === 401 || resp.status === 403) {
        await clearSession();
        return;
      }

      if (resp.ok) {
        const json = (await resp.json()) as {
          authenticated?: boolean;
          user?: MobileAuthUser;
        };
        if (json.authenticated && json.user) {
          setToken(storedToken);
          setUser(json.user);
          await secureSet(USER_KEY, JSON.stringify(json.user));
          return;
        }
      }

      // If offline/unreachable, fall back to cached user metadata if token exists
      const cachedUser = await secureGet(USER_KEY);
      if (cachedUser) {
        setToken(storedToken);
        setUser(JSON.parse(cachedUser) as MobileAuthUser);
      } else {
        await clearSession();
      }
    } catch {
      const cachedUser = await secureGet(USER_KEY);
      const storedToken = await secureGet(TOKEN_KEY);
      if (storedToken && cachedUser) {
        setToken(storedToken);
        setUser(JSON.parse(cachedUser) as MobileAuthUser);
      }
    } finally {
      setIsLoading(false);
    }
  }, [apiBaseUrl, clearSession]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const signInWithToken = useCallback(
    async (newToken: string, newUser: MobileAuthUser) => {
      await Promise.all([
        secureSet(TOKEN_KEY, newToken),
        secureSet(USER_KEY, JSON.stringify(newUser)),
      ]);
      setToken(newToken);
      setUser(newUser);
    },
    []
  );

  const signOut = useCallback(async () => {
    await clearSession();
  }, [clearSession]);

  const isAdmin = Boolean(
    user && (user.role === 'admin' || user.roles?.includes('admin'))
  );

  return (
    <MobileSessionContext.Provider
      value={{
        token,
        user,
        isLoading,
        isAuthenticated: Boolean(token && user),
        isAdmin,
        apiBaseUrl,
        signInWithToken,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </MobileSessionContext.Provider>
  );
}

export function useMobileSession(): MobileSessionContextValue {
  const ctx = useContext(MobileSessionContext);
  if (!ctx) {
    throw new Error('useMobileSession must be used inside MobileSessionProvider');
  }
  return ctx;
}
