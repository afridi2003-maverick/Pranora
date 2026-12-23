import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, requireAdmin } from '../../../../lib/adminAuth';

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { data, error } = await ctx.supabaseAdmin
    .from('app_settings')
    .select('key, value, description, updated_at')
    .order('key', { ascending: true });

  if (error) {
    // Graceful fallback if migration not yet applied to Supabase Cloud
    return NextResponse.json({
      settings: [
        {
          key: 'maintenance_mode',
          value: {
            enabled: false,
            message_bn: 'রক্ষণাবেক্ষণ চলছে। কিছুক্ষণ পরে চেষ্টা করুন।',
            message_en: 'Maintenance in progress. Please check back soon.',
          },
          description: 'Global maintenance mode toggle',
        },
        {
          key: 'feature_flags',
          value: {
            ai_vet: true,
            shop: true,
            adoption: true,
            rescue: true,
            online_consult: true,
            pet_taxi: true,
            training: true,
            sitting: true,
            new_registrations: true,
          },
          description: 'Enable or disable app modules',
        },
      ],
      needsMigration: true,
    });
  }

  return NextResponse.json({ settings: data || [], needsMigration: false });
}

export async function PATCH(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  let body: { key?: string; value?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (!body.key || !['maintenance_mode', 'feature_flags'].includes(body.key) || !body.value) {
    return NextResponse.json({ error: 'Invalid settings key or value.' }, { status: 400 });
  }

  const { error } = await ctx.supabaseAdmin.from('app_settings').upsert(
    {
      key: body.key,
      value: body.value,
      updated_by: ctx.adminUser.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAdminAudit(ctx, 'SETTINGS_UPDATE', 'app_settings', null, null, {
    key: body.key,
    value: body.value,
  });

  return NextResponse.json({ success: true });
}
