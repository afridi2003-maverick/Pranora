import { NextRequest, NextResponse } from 'next/server';
import { verifyProviderDocument, verifyRoleRequest, type VerifiableRole } from '@pranora/api';
import {
  badRequest,
  isUuid,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';

const ROLES: readonly VerifiableRole[] = ['rescuer', 'shelter', 'vet', 'provider', 'adoption_lister'];

/** Decides a role request or a document. The person gets a notification with the reason. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');
  const { action, userId, role, documentId } = body;
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
  if (action !== 'approve' && action !== 'reject') return badRequest('Invalid action.');

  const decision = { action, adminId: ctx.adminUser.id, note: note || undefined } as const;
  try {
    // `asUser`: the change itself is still checked by the database as this admin
    if (isUuid(documentId)) {
      await verifyProviderDocument(ctx.asUser, { ...decision, documentId }, ctx.supabaseAdmin);
    } else if (isUuid(userId) && ROLES.includes(role as VerifiableRole)) {
      await verifyRoleRequest(
        ctx.asUser,
        { ...decision, userId, role: role as VerifiableRole },
        ctx.supabaseAdmin
      );
    } else {
      return badRequest('Invalid request.');
    }
  } catch (err) {
    return serverError('decide verification', err);
  }
  return NextResponse.json({ success: true });
}
