import { NextResponse } from 'next/server';
import { GuestOrderProofSchema } from '@pranora/validation';
import { corsHeaders, preflight } from '../../../../../lib/auth-server';
import { isGuestProofValid } from '../../../../../lib/guestOrderCheck';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const OPTIONS = preflight;

/** Tells a guest whether the emailed code is right, before the payment step. The order checks it again. */
export async function POST(request: Request) {
  const headers = corsHeaders(request);
  const proof = GuestOrderProofSchema.safeParse(await request.json().catch(() => null));
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return NextResponse.json({ code: 'unavailable' }, { status: 503, headers });
  if (!proof.success || !(await isGuestProofValid(secret, proof.data))) {
    return NextResponse.json({ code: 'bad_code' }, { status: 403, headers });
  }
  return NextResponse.json({ ok: true }, { headers });
}
