import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  isUuid,
  logAdminAudit,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../../lib/adminAuth';
import { ACCOUNT_STATUSES, USER_ROLES } from '../../../../../lib/adminRoles';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { supabaseAdmin, adminUser } = ctx;
  const { id: userId } = await context.params;
  if (!isUuid(userId)) return badRequest('Invalid user ID.');

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');
  const { account_status: status, role, role_action: roleAction } = body;

  // Check everything before changing anything, so a bad request never half-applies.
  if (status === undefined && role === undefined) return badRequest('Nothing to change.');
  if (status !== undefined && !(ACCOUNT_STATUSES as readonly unknown[]).includes(status)) {
    return badRequest('Invalid account_status.');
  }
  if (role !== undefined) {
    if (!(USER_ROLES as readonly unknown[]).includes(role)) return badRequest('Invalid role.');
    if (roleAction !== 'grant' && roleAction !== 'revoke') return badRequest('Invalid role_action.');
  }
  if (
    userId.toLowerCase() === adminUser.id.toLowerCase() &&
    ((status !== undefined && status !== 'active') || (role === 'admin' && roleAction === 'revoke'))
  ) {
    return badRequest('You cannot suspend, block, or revoke admin role from your own account.');
  }

  const { data: before, error: readError } = await supabaseAdmin
    .from('profiles')
    .select('account_status')
    .eq('id', userId)
    .maybeSingle();
  if (readError) return serverError('read user', readError);
  if (!before) return badRequest('This user no longer exists.', 404);

  if (status !== undefined) {
    const { error } = await supabaseAdmin
      .from('profiles')
      .update({ account_status: status })
      .eq('id', userId);
    if (error) return serverError('change account status', error);

    // Also stop them from signing in again. Both states last until an admin lifts them.
    const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      ban_duration: status === 'active' ? 'none' : '87600h',
    });

    await logAdminAudit(
      ctx,
      'USER_STATUS_CHANGE',
      'profiles',
      userId,
      { account_status: before.account_status },
      { account_status: status }
    );
    if (banError) return serverError('change sign-in ban', banError);
  }

  if (role !== undefined) {
    if (roleAction === 'grant') {
      const { error } = await supabaseAdmin.from('user_roles').upsert(
        {
          user_id: userId,
          role,
          status: 'verified',
          verified_by: adminUser.id,
          verified_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,role' }
      );
      if (error) return serverError('grant role', error);
      await logAdminAudit(ctx, 'ROLE_GRANT', 'user_roles', userId, null, { role });
    } else {
      const { error } = await supabaseAdmin
        .from('user_roles')
        .delete()
        .eq('user_id', userId)
        .eq('role', role as string);
      if (error) return serverError('revoke role', error);
      await logAdminAudit(ctx, 'ROLE_REVOKE', 'user_roles', userId, { role }, null);
    }
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { id: userId } = await context.params;
  if (!isUuid(userId)) return badRequest('Invalid user ID.');
  if (userId.toLowerCase() === ctx.adminUser.id.toLowerCase()) {
    return badRequest('You cannot delete your own admin account.');
  }

  const { data: before, error: readError } = await ctx.supabaseAdmin
    .from('profiles')
    .select('account_status, created_at')
    .eq('id', userId)
    .maybeSingle();
  if (readError) return serverError('read user', readError);
  if (!before) return badRequest('This user no longer exists.', 404);

  const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(userId);
  if (error) return serverError('delete user', error);

  await logAdminAudit(ctx, 'USER_DELETE', 'profiles', userId, before, null);
  return NextResponse.json({ success: true });
}
