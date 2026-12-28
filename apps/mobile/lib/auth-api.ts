import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { createAuthApi, type TypedSupabaseClient, type VerifiableRole } from '@pranora/api';

/**
 * Origin of the web app, which hosts /api/auth for both apps.
 * Release builds need EXPO_PUBLIC_API_URL. In development it is the computer running Expo, port 3000.
 */
export function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (!__DEV__) throw new Error('EXPO_PUBLIC_API_URL is not set');
  const host = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:3000`;
}

export const authApi = (token?: string | null) => createAuthApi({ baseUrl: apiBaseUrl(), client: 'mobile', token });

type VerificationDecision = { action: 'approve' | 'reject'; note?: string } & (
  | { userId: string; role: VerifiableRole }
  | { documentId: string }
  | { businessId: string }
);

/** Decides a role request, a document or a business on the web server, which checks that the caller is an admin. */
export async function decideVerification(client: TypedSupabaseClient, decision: VerificationDecision): Promise<void> {
  const { data } = await client.auth.getSession();
  const response = await fetch(`${apiBaseUrl()}/api/admin/verifications`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session?.access_token ?? ''}`,
    },
    body: JSON.stringify(decision),
  });
  if (response.status === 409) throw new Error('vet_number_taken');
  if (!response.ok) throw new Error(`Verification was not saved (${response.status})`);
}
