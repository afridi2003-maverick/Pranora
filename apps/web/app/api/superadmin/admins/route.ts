import { NextRequest, NextResponse } from 'next/server';
import {
  adminChangeError,
  badRequest,
  isUuid,
  readJsonObject,
  requireSuperAdmin,
  serverError,
} from '../../../../lib/adminAuth';
import { ADMIN_ROLES, isAdminRole } from '../../../../lib/adminRoles';

export async function GET(req: NextRequest) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { data, error } = await ctx.supabaseAdmin
    .from('user_roles')
    .select(
      'user_id, role, status, verified_at, profiles!user_roles_user_id_fkey(full_name, email, account_status, is_blocked)'
    )
    .in('role', [...ADMIN_ROLES])
    .order('verified_at', { ascending: true });
  if (error) return serverError('list admins', error);

  const rows = (data ?? []) as unknown as Array<{
    user_id: string;
    role: string;
    status: string;
    verified_at: string | null;
    profiles: {
      full_name: string | null;
      email: string | null;
      account_status: string;
      is_blocked: boolean;
    } | null;
  }>;

  const admins = new Map<string, { roles: string[]; [key: string]: unknown }>();
  for (const row of rows) {
    if (row.status !== 'verified') continue;
    const known = admins.get(row.user_id);
    if (known) {
      known.roles.push(row.role);
      continue;
    }
    admins.set(row.user_id, {
      id: row.user_id,
      full_name: row.profiles?.full_name ?? null,
      email: row.profiles?.email ?? null,
      active: row.profiles?.account_status === 'active' && !row.profiles.is_blocked,
      since: row.verified_at,
      roles: [row.role],
    });
  }
  return NextResponse.json({ admins: [...admins.values()] });
}

/** Adds, removes, suspends or restores an admin. The database decides whether it is allowed. */
export async function POST(req: NextRequest) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');
  const { user_id: userId, action, role, reason } = body;
  if (!isUuid(userId)) return badRequest('Invalid user ID.');
  if (typeof reason !== 'string') {
    return adminChangeError('change admin', { message: 'reason_required' });
  }

  if (action === 'grant' || action === 'remove') {
    if (!isAdminRole(role)) return badRequest('Invalid role.');
    const { error } = await ctx.asUser.rpc('change_admin_role', {
      p_user_id: userId,
      p_role: role,
      p_action: action,
      p_reason: reason,
    });
    if (error) return adminChangeError(`${action} admin role`, error);
    return NextResponse.json({ success: true });
  }

  if (action === 'suspend' || action === 'restore') {
    const { error } = await ctx.asUser.rpc('set_admin_account_status', {
      p_user_id: userId,
      p_status: action === 'suspend' ? 'suspended' : 'active',
      p_reason: reason,
    });
    if (error) return adminChangeError(`${action} admin`, error);

    // Their admin rights already follow the account status; this also stops new sign-ins.
    const { error: banError } = await ctx.supabaseAdmin.auth.admin.updateUserById(userId, {
      ban_duration: action === 'suspend' ? '87600h' : 'none',
    });
    if (banError) return serverError('change sign-in ban', banError);
    return NextResponse.json({ success: true });
  }

  return badRequest('Invalid action.');
}
