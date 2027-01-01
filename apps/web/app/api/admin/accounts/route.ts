import { NextRequest, NextResponse } from 'next/server';
import { isDoctorAccount, listAccountDoctors } from '@pranora/api';
import {
  adminChangeError,
  badRequest,
  readPaging,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';
import type { Accounts } from '../../../../features/admin-accounts/types';

const KINDS = ['all', 'shop', 'clinic'];

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const params = req.nextUrl.searchParams;
  const kind = params.get('kind') ?? 'all';
  if (!KINDS.includes(kind)) return badRequest('Invalid kind.');
  const { pageSize, from } = readPaging(params, 20, 100);

  // The database adds the money up, and checks once more that this is an admin
  const { data, error } = await ctx.asUser.rpc('get_platform_accounts', {
    p_kind: kind,
    p_limit: pageSize,
    p_offset: from,
  });
  if (error) return adminChangeError('platform accounts', error);

  // A doctor's fees are kept under the business they registered; the admins know the doctor
  const result = data as Accounts;
  const doctorAccounts = result.accounts.filter(({ type }) => isDoctorAccount(type));
  if (doctorAccounts.length === 0) return NextResponse.json(result);
  try {
    const { data: owners, error: ownersError } = await ctx.supabaseAdmin
      .from('providers')
      .select('id, owner_user_id')
      .in('id', doctorAccounts.map(({ id }) => id));
    if (ownersError) throw ownersError;
    const ownerOf = new Map(owners.map((row) => [row.id, row.owner_user_id]));
    const doctors = await listAccountDoctors(ctx.supabaseAdmin, [...ownerOf.values()]);
    return NextResponse.json({
      ...result,
      accounts: result.accounts.map((account) => {
        const doctor = doctors.get(ownerOf.get(account.id) ?? '');
        return doctor && (doctor.full_name_bn || doctor.full_name_en)
          ? { ...account, name_bn: doctor.full_name_bn, name_en: doctor.full_name_en }
          : account;
      }),
    });
  } catch (cause) {
    return serverError('doctors of the accounts', cause);
  }
}
