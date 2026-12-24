import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '../../../lib/adminAuth';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_MAINTENANCE, readSetting } from '../../../lib/appSettings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The two settings every visitor's page needs. If they cannot be read, the app stays open. */
export async function GET() {
  const settings: Record<string, unknown> = {
    maintenance_mode: DEFAULT_MAINTENANCE,
    feature_flags: DEFAULT_FEATURE_FLAGS,
  };
  try {
    const { data, error } = await getSupabaseAdminClient()
      .from('app_settings')
      .select('key, value')
      .in('key', Object.keys(settings));
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      settings[row.key] = readSetting(row.key, row.value) ?? settings[row.key];
    }
  } catch (err) {
    console.error('[settings]', err instanceof Error ? err.message : err);
  }
  return NextResponse.json(settings, {
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30' },
  });
}
