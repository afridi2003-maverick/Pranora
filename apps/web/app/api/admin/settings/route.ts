import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  logAdminAudit,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_MAINTENANCE, readSetting } from '../../../../lib/appSettings';

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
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
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  const key = body?.key;
  const value = body && typeof key === 'string' ? readSetting(key, body.value) : null;
  if (typeof key !== 'string' || !value) return badRequest('Invalid settings key or value.');

  const { data: before, error: readError } = await ctx.supabaseAdmin
    .from('app_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (readError) return serverError('read setting', readError);

  const { error } = await ctx.supabaseAdmin.from('app_settings').upsert(
    {
      key,
      value,
      updated_by: ctx.adminUser.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) return serverError('save setting', error);

  await logAdminAudit(
    ctx,
    'SETTINGS_UPDATE',
    'app_settings',
    null,
    before && { key, value: before.value },
    { key, value }
  );
  return NextResponse.json({ success: true });
}
