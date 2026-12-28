import crypto from 'node:crypto';
import type { GuestOrderProof } from '@pranora/validation';

const LIFETIME_MS = 10 * 60_000;

// Nothing is stored: the token carries the expiry and a signature over the address and the code.
// The code itself is only in the email, and guesses are limited by the route.
function sign(secret: string, email: string, code: string, expires: number): string {
  return crypto.createHmac('sha256', secret).update(`guest-order|${email}|${code}|${expires}`).digest('hex');
}

export function issueGuestCode(secret: string, email: string, now = Date.now()) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const expires = now + LIFETIME_MS;
  return { code, token: `${expires}.${sign(secret, email, code, expires)}` };
}

export function checkGuestCode(secret: string, proof: GuestOrderProof, now = Date.now()): boolean {
  const [expiresText = '', signature = ''] = proof.token.split('.');
  const expires = Number(expiresText);
  if (!Number.isSafeInteger(expires) || expires < now) return false;
  const expected = Buffer.from(sign(secret, proof.email, proof.code, expires));
  const given = Buffer.from(signature);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}
