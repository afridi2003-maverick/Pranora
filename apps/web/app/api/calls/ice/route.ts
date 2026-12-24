import { NextRequest, NextResponse } from 'next/server';
import { badRequest, requireAuth } from '../../../../lib/adminAuth';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STUN = { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] };

/**
 * Servers that help two browsers reach each other. The relay is optional, and its login is
 * given only to signed-in people because relayed traffic can cost money.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  if ((await takeRequestSlot('call-ice', auth.user.id, 30, 600)) > 0) {
    return badRequest('Too many attempts. Please wait and try again.', 429);
  }

  const urls = (process.env.TURN_URLS ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);
  const username = process.env.TURN_USERNAME?.trim();
  const credential = process.env.TURN_CREDENTIAL?.trim();
  const relay = urls.length > 0 && username && credential ? [{ urls, username, credential }] : [];

  return NextResponse.json(
    { iceServers: [STUN, ...relay] },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
