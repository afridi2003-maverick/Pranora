import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, requireAdmin } from '../../../../../lib/adminAuth';

export async function PATCH(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const targetUserId = context.params.id;
  if (!/^[0-9a-f-]{36}$/i.test(targetUserId)) {
    return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
  }

  let body: {
    account_status?: 'active' | 'suspended' | 'blocked';
    role?: string;
    role_action?: 'grant' | 'revoke';
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const { supabaseAdmin, adminUser } = ctx;

  // Prevent admin from accidentally blocking/demoting themselves
  if (
    targetUserId === adminUser.id &&
    ((body.account_status && body.account_status !== 'active') ||
      (body.role === 'admin' && body.role_action === 'revoke'))
  ) {
    return NextResponse.json(
      { error: 'You cannot suspend, block, or revoke admin role from your own account.' },
      { status: 400 }
    );
  }

  if (body.account_status) {
    if (!['active', 'suspended', 'blocked'].includes(body.account_status)) {
      return NextResponse.json({ error: 'Invalid account_status.' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('profiles')
      .update({ account_status: body.account_status })
      .eq('id', targetUserId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Ban / unban in Supabase Auth so blocked users cannot mint new tokens
    if (body.account_status === 'blocked') {
      await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        ban_duration: '87600h',
      });
    } else if (body.account_status === 'suspended') {
      await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        ban_duration: '168h',
      });
    } else {
      await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        ban_duration: 'none',
      });
    }

    await logAdminAudit(ctx, 'USER_STATUS_CHANGE', 'profiles', targetUserId, null, {
      account_status: body.account_status,
    });
  }

  if (body.role && body.role_action) {
    const allowedRoles = ['owner', 'vet', 'clinic_admin', 'groomer', 'trainer', 'sitter', 'shelter', 'rescuer', 'admin'];
    if (!allowedRoles.includes(body.role)) {
      return NextResponse.json({ error: 'Invalid role.' }, { status: 400 });
    }

    if (body.role_action === 'grant') {
      const { error } = await supabaseAdmin.from('user_roles').upsert(
        {
          user_id: targetUserId,
          role: body.role,
          status: 'verified',
          verified_by: adminUser.id,
          verified_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,role' }
      );
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await logAdminAudit(ctx, 'ROLE_GRANT', 'user_roles', targetUserId, null, {
        role: body.role,
      });
    } else if (body.role_action === 'revoke') {
      const { error } = await supabaseAdmin
        .from('user_roles')
        .delete()
        .eq('user_id', targetUserId)
        .eq('role', body.role);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await logAdminAudit(ctx, 'ROLE_REVOKE', 'user_roles', targetUserId, {
        role: body.role,
      });
    }
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const targetUserId = context.params.id;
  if (!/^[0-9a-f-]{36}$/i.test(targetUserId)) {
    return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
  }

  if (targetUserId === ctx.adminUser.id) {
    return NextResponse.json(
      { error: 'You cannot delete your own admin account.' },
      { status: 400 }
    );
  }

  const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(targetUserId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAdminAudit(ctx, 'USER_DELETE', 'profiles', targetUserId, null, { deleted: true });
  return NextResponse.json({ success: true });
}
