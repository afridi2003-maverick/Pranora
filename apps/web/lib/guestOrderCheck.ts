import type { GuestOrderProof } from '@pranora/validation';
import { checkGuestCode } from './guestOrderCode';
import { takeRequestSlot } from './rateLimit';

/** Ten tries for an address in ten minutes, so the code cannot be guessed. */
export async function isGuestProofValid(secret: string, proof: GuestOrderProof): Promise<boolean> {
  if ((await takeRequestSlot('guest-code-try', proof.email, 10, 600)) > 0) return false;
  return checkGuestCode(secret, proof);
}
