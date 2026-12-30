import { NextRequest, NextResponse } from 'next/server';
import { adminChangeError, badRequest, readPaging, requireSuperAdmin } from '../../../../lib/adminAuth';

const KINDS = ['all', 'shop', 'clinic'];

export async function GET(req: NextRequest) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const params = req.nextUrl.searchParams;
  const kind = params.get('kind') ?? 'all';
  if (!KINDS.includes(kind)) return badRequest('Invalid kind.');
  const { pageSize, from } = readPaging(params, 20, 100);

  // The database adds the money up, and checks once more that this is a super admin
  const { data, error } = await ctx.asUser.rpc('get_platform_accounts', {
    p_kind: kind,
    p_limit: pageSize,
    p_offset: from,
  });
  if (error) return adminChangeError('platform accounts', error);
  return NextResponse.json(data);
}
