import type { AccountInput } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import { storePhotos } from '../photos';
import { updateProfile, type ProfileRow, type ProfileUpdate } from './index';

/** The name, number and district were saved, but the new photo was not. */
class AccountPhotoError extends Error {}

/** Why an account could not be saved, so the form can say it. */
export function accountErrorKey(
  error: unknown
): 'phoneTaken' | 'phoneLocked' | 'photoFailed' | 'failed' {
  if (error instanceof AccountPhotoError) return 'photoFailed';
  const { code, message = '' } = (error ?? {}) as { code?: string; message?: string };
  if (code === '23505') return 'phoneTaken';
  return message.includes('confirmed by code') ? 'phoneLocked' : 'failed';
}

/**
 * Saves what a person changed about their own account. A new photo is stored last, so that a
 * photo that cannot be stored does not lose the rest.
 */
export async function saveMyAccount(
  client: TypedSupabaseClient,
  userId: string,
  input: AccountInput
): Promise<ProfileRow> {
  const { avatar_url: photo, ...details } = input;
  if (!photo?.startsWith('data:')) return updateProfile(client, userId, input as ProfileUpdate);

  await updateProfile(client, userId, details as ProfileUpdate);
  try {
    const [address] = await storePhotos(client, [photo]);
    return await updateProfile(client, userId, { avatar_url: address });
  } catch (cause) {
    throw new AccountPhotoError(cause instanceof Error ? cause.message : 'Photo was not saved');
  }
}
