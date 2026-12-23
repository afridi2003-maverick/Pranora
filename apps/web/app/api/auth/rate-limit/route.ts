import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '../../../../lib/adminAuth';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req) ?? 'unknown';
  let identifier = '';
  try {
    const body = (await req.json()) as { identifier?: string };
    identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
  } catch {
    // ignore invalid json
  }

  const key = `auth:${ip}:${identifier || 'anon'}`;
  const result = checkRateLimit(key, 8, 60_000);

  if (!result.allowed) {
    return NextResponse.json(
      {
        error: `Too many login attempts. Please wait ${result.retryAfterSec}s before trying again.`,
        retryAfterSec: result.retryAfterSec,
      },
      { status: 429, headers: { 'Retry-After': String(result.retryAfterSec) } }
    );
  }

  return NextResponse.json({ allowed: true, remaining: result.remaining });
}
