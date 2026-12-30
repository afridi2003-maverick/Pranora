import { NextRequest, NextResponse } from 'next/server';
import {
  adminChangeError,
  badRequest,
  isUuid,
  readPaging,
  requireSuperAdmin,
} from '../../../../../lib/adminAuth';

/** The orders, visits and consultations behind one shop's or clinic's total. */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { id } = await context.params;
  if (!isUuid(id)) return badRequest('Invalid account ID.');
  const { pageSize, from } = readPaging(req.nextUrl.searchParams, 10, 100);

  const { data, error } = await ctx.asUser.rpc('get_platform_account_sales', {
    p_provider_id: id,
    p_limit: pageSize,
    p_offset: from,
  });
  if (error) return adminChangeError('platform account sales', error);
  return NextResponse.json(data);
}
