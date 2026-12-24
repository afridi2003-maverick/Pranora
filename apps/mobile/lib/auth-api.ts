import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { createAuthApi } from '@pranora/api';

/**
 * Origin of the web app, which hosts /api/auth for both apps.
 * Release builds need EXPO_PUBLIC_API_URL. In development it is the computer running Expo, port 3000.
 */
function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (!__DEV__) throw new Error('EXPO_PUBLIC_API_URL is not set');
  const host = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:3000`;
}

export const authApi = (token?: string | null) => createAuthApi({ baseUrl: apiBaseUrl(), client: 'mobile', token });
