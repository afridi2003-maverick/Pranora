import { NextRequest, NextResponse } from 'next/server';
import { adminChangeError, requireAdmin } from '../../../../lib/adminAuth';

/** For admins too: the database checks the same. */
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { data, error } = await ctx.asUser.rpc('get_superadmin_overview');
  if (error) return adminChangeError('platform overview', error);
  return NextResponse.json(data);
}
