import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '../../../lib/adminAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Checks on every call that the app can reach its database. */
export async function GET() {
  let database = false;
  try {
    const { error } = await getSupabaseAdminClient()
      .from('services')
      .select('id')
      .limit(1)
      .abortSignal(AbortSignal.timeout(3000));
    if (error) throw new Error(error.message);
    database = true;
  } catch (err) {
    console.error('[health] database', err instanceof Error ? err.message : err);
  }

  return NextResponse.json(
    { status: database ? 'healthy' : 'unhealthy', database, timestamp: new Date().toISOString() },
    { status: database ? 200 : 503, headers: { 'Cache-Control': 'no-store' } }
  );
}
