import { NextResponse } from 'next/server';
import { corsHeaders, preflight } from '../../../../lib/auth-server';

export const runtime = 'nodejs';

export const OPTIONS = preflight;

/**
 * Ordering needs an account now. App versions from before that still ask here, and turn this
 * code into a message to sign in.
 */
export function POST(request: Request) {
  return NextResponse.json({ code: 'unavailable' }, { status: 403, headers: corsHeaders(request) });
}
