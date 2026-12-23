import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, readJsonObject } from '../../../../lib/adminAuth';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req) ?? 'unknown';
  const body = await readJsonObject(req);
  const identifier =
    typeof body?.identifier === 'string' ? body.identifier.trim().toLowerCase().slice(0, 200) : '';

  // Many mobile users share one address, so the per-address limit is the looser one. The
  // account limit includes the address, so nobody can lock another person out of their account.
  const waits = await Promise.all([
    takeRequestSlot('auth-ip', ip, 60, 60),
    takeRequestSlot('auth-id', `${ip}|${identifier}`, 8, 60),
  ]);
  const retryAfterSec = Math.max(...waits);

  if (retryAfterSec > 0) {
    return NextResponse.json(
      { error: 'Too many attempts. Please wait and try again.', retryAfterSec },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
    );
  }
  return NextResponse.json({ allowed: true });
}
