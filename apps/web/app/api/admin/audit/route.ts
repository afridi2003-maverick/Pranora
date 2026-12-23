import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/server-auth';
import { getStore } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const tableName = (searchParams.get('tableName') || 'all').trim();
  const action = (searchParams.get('action') || 'all').trim();
  const search = (searchParams.get('search') || '').trim().toLowerCase();
  const page = Math.max(1, Number(searchParams.get('page') || '1'));
  const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') || '15')));

  const store = await getStore();
  let logs = [...store.auditLogs];

  if (tableName !== 'all') {
    logs = logs.filter((l) => l.table_name === tableName);
  }
  if (action !== 'all') {
    logs = logs.filter((l) => l.action === action);
  }
  if (search) {
    logs = logs.filter(
      (l) =>
        (l.actor_name && l.actor_name.toLowerCase().includes(search)) ||
        l.action.toLowerCase().includes(search) ||
        l.table_name.toLowerCase().includes(search)
    );
  }

  const total = logs.length;
  const offset = (page - 1) * limit;
  return NextResponse.json({
    logs: logs.slice(offset, offset + limit),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}
