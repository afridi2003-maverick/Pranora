import type { AccountInput } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import { storePhotos } from '../photos';
import { updateProfile, type ProfileRow, type ProfileUpdate } from './index';

/** Why an account could not be saved, so the form can say it. */
export function accountErrorKey(error: unknown): 'phoneTaken' | 'phoneLocked' | 'failed' {
  const { code, message = '' } = (error ?? {}) as { code?: string; message?: string };
  if (code === '23505') return 'phoneTaken';
  return message.includes('confirmed by code') ? 'phoneLocked' : 'failed';
}

/** Saves what a person changed about their own account. */
export async function saveMyAccount(
  client: TypedSupabaseClient,
  userId: string,
  input: AccountInput
): Promise<ProfileRow> {
  const [photo] = await storePhotos(client, input.avatar_url ? [input.avatar_url] : []);
  return updateProfile(client, userId, { ...input, avatar_url: photo ?? null } as ProfileUpdate);
}
