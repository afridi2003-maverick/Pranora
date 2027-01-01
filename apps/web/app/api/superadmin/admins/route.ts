import { NextRequest, NextResponse } from 'next/server';
import { createAdminSchema } from '@pranora/validation';
import {
  adminChangeError,
  badRequest,
  isUuid,
  readJsonObject,
  requireAdmin,
  requireSuperAdmin,
  serverError,
  type AdminAuthContext,
} from '../../../../lib/adminAuth';
import { ADMIN_ROLES, isAdminRole, type AdminRole } from '../../../../lib/adminRoles';
import { buildAdminAddedEmail } from '../../../../lib/authEmailText';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from '../../../../lib/smtp';

/** Admins read the names for the audit log. Only a super admin changes anything here. */
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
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

/** The database keeps a reason with every change. Adding someone does not ask for one. */
const ADD_REASON = 'Added by a super admin';

/** Tells someone they are an admin now. The role stays when the email fails, so this only reports it. */
async function emailNewAdmin(
  req: NextRequest,
  to: string | null | undefined,
  role: AdminRole,
  isNewAccount: boolean
): Promise<boolean> {
  const smtp = readSmtpConfigFromEnv();
  if (!smtp || !to) return false;
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || new URL(req.url).origin;
  try {
    await sendMailViaSmtp(smtp, {
      to,
      ...buildAdminAddedEmail(role, isNewAccount, `${baseUrl}/bn/staff-login`),
    });
    return true;
  } catch (err) {
    console.error('[admin] new admin email', err instanceof Error ? err.message : err);
    return false;
  }
}

const refuse = (code: string, status: number) =>
  NextResponse.json({ error: code, code }, { status });

/** Makes a new account with an email and password and gives it the admin role. */
async function createAdmin(req: NextRequest, ctx: AdminAuthContext, body: Record<string, unknown>) {
  const parsed = createAdminSchema.safeParse(body);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === 'email') return refuse('email_invalid', 400);
    if (field === 'password') return refuse('password_weak', 400);
    return badRequest('Invalid admin details.');
  }
  const { fullName, email, password, role } = parsed.data;
  if ((await takeRequestSlot('create-admin', ctx.adminUser.id, 20, 3600)) > 0) {
    return refuse('too_many', 429);
  }

  // An existing account keeps its own password. It gets the role through the search instead.
  const { data: taken, error: takenError } = await ctx.supabaseAdmin.rpc('check_signup_duplicates', {
    p_phone: null,
    p_email: email,
  });
  if (takenError) return serverError('check admin email', takenError);
  if (taken?.email_exists) return refuse('email_taken', 409);

  const { data, error } = await ctx.supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : {},
  });
  if (error) {
    if (error.code === 'email_exists') return refuse('email_taken', 409);
    if (error.code === 'weak_password') return refuse('password_weak', 400);
    return serverError('create admin account', error);
  }

  const userId = data.user.id;
  const { error: roleError } = await ctx.asUser.rpc('change_admin_role', {
    p_user_id: userId,
    p_role: role,
    p_action: 'grant',
    p_reason: ADD_REASON,
  });
  if (roleError) {
    // Without the role the account made above is of no use and would block the email
    const { error: undoError } = await ctx.supabaseAdmin.auth.admin.deleteUser(userId);
    if (undoError) console.error('[admin] unused admin account left behind', userId, undoError.message);
    return adminChangeError('grant new admin role', roleError);
  }

  // Every new account starts as a pet owner. This one was made only to be an admin.
  const { error: ownerError } = await ctx.supabaseAdmin
    .from('user_roles')
    .delete()
    .eq('user_id', userId)
    .eq('role', 'owner');
  if (ownerError) console.error('[admin] owner role stayed on new admin', userId, ownerError.message);

  const emailed = await emailNewAdmin(req, email, role, true);
  return NextResponse.json({ success: true, emailed }, { status: 201 });
}

/** Creates, adds, removes, suspends or restores an admin. The database decides whether it is allowed. */
export async function POST(req: NextRequest) {
  const ctx = await requireSuperAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');
  if (body.action === 'create') return createAdmin(req, ctx, body);
  const { user_id: userId, action, role } = body;
  const reason = action === 'grant' ? ADD_REASON : body.reason;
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
    if (action === 'grant') {
      const { data } = await ctx.supabaseAdmin.auth.admin.getUserById(userId);
      const emailed = await emailNewAdmin(req, data.user?.email, role, false);
      return NextResponse.json({ success: true, emailed });
    }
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
