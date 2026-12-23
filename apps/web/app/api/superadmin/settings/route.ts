import { NextRequest, NextResponse } from 'next/server';
import {
  adminChangeError,
  badRequest,
  readJsonObject,
  requireSuperAdmin,
  serverError,
} from '../../../../lib/adminAuth';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_MAINTENANCE, readSetting } from '../../../../lib/appSettings';

export async function GET(req: NextRequest) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { data, error } = await ctx.supabaseAdmin
    .from('app_settings')
    .select('key, value, description, updated_at')
    .order('key', { ascending: true });

  // The settings table is missing until its migration has been applied.
  if (error && ['42P01', 'PGRST205'].includes(error.code)) {
    return NextResponse.json({
      settings: [
        { key: 'maintenance_mode', value: DEFAULT_MAINTENANCE },
        { key: 'feature_flags', value: DEFAULT_FEATURE_FLAGS },
      ],
      needsMigration: true,
    });
  }
  if (error) return serverError('read settings', error);

  return NextResponse.json({ settings: data ?? [], needsMigration: false });
}

export async function PATCH(req: NextRequest) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  const key = body?.key;
  const value = body && typeof key === 'string' ? readSetting(key, body.value) : null;
  if (typeof key !== 'string' || !value) return badRequest('Invalid settings key or value.');

  // Saved as the super admin, so the database checks the right again and records the change.
  const { error } = await ctx.asUser.from('app_settings').upsert(
    {
      key,
      value,
      updated_by: ctx.adminUser.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) return adminChangeError('save setting', error);

  return NextResponse.json({ success: true });
}
