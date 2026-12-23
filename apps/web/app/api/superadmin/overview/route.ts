import { NextRequest, NextResponse } from 'next/server';
import { adminChangeError, requireSuperAdmin } from '../../../../lib/adminAuth';

export async function GET(req: NextRequest) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { data, error } = await ctx.asUser.rpc('get_superadmin_overview');
  if (error) return adminChangeError('super admin overview', error);
  return NextResponse.json(data);
}
