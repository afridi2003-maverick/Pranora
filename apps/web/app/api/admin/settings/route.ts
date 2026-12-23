import { NextResponse } from 'next/server';
import { getClientIp } from '../../../../lib/rate-limit';
import { requireAdmin } from '../../../../lib/server-auth';
import { appendAuditLog, getStore, saveStore } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const store = await getStore();
  return NextResponse.json({ settings: store.settings });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    key?: string;
    value?: boolean | string | number;
  };

  if (!body.key || body.value === undefined) {
    return NextResponse.json({ error: 'key and value are required.' }, { status: 400 });
  }

  const store = await getStore();
  const setting = store.settings.find((s) => s.key === body.key);
  if (!setting) {
    return NextResponse.json({ error: 'Setting key not found.' }, { status: 404 });
  }

  const oldValue = setting.value;
  setting.value = body.value;
  setting.updatedAt = new Date().toISOString();

  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    action: 'UPDATE',
    tableName: 'app_config',
    recordId: null,
    oldData: { key: setting.key, value: oldValue },
    newData: { key: setting.key, value: setting.value },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, setting });
}
