import { NextResponse } from 'next/server';
import { requireAuth } from '../../../lib/server-auth';
import { getStore } from '../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const store = await getStore();
  return NextResponse.json({
    announcements: store.announcements,
    maintenanceMode: Boolean(
      store.settings.find((s) => s.key === 'system.maintenance_mode')?.value
    ),
  });
}
