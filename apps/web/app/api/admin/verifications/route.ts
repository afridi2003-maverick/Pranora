import { NextRequest, NextResponse } from 'next/server';
import {
  verifyProvider,
  verifyProviderDocument,
  verifyRoleRequest,
  type TypedSupabaseClient,
  type VerifiableRole,
} from '@pranora/api';
import {
  badRequest,
  isUuid,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';

const ROLES: readonly VerifiableRole[] = ['rescuer', 'shelter', 'vet', 'provider', 'adoption_lister'];

/** Decides a role request, a document or a whole business. The person gets a notification with the reason. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');
  const { action, userId, role, documentId, businessId } = body;
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
  if (action !== 'approve' && action !== 'reject') return badRequest('Invalid action.');

  const decision = { action, adminId: ctx.adminUser.id, note: note || undefined } as const;
  const asAdmin = ctx.asUser as unknown as TypedSupabaseClient;
  const server = ctx.supabaseAdmin as unknown as TypedSupabaseClient;
  try {
    // `asAdmin`: the change itself is still checked by the database as this admin
    if (isUuid(businessId)) {
      await verifyProvider(asAdmin, { action, adminId: ctx.adminUser.id, providerId: businessId });
    } else if (isUuid(documentId)) {
      await verifyProviderDocument(asAdmin, { ...decision, documentId }, server);
    } else if (isUuid(userId) && ROLES.includes(role as VerifiableRole)) {
      await verifyRoleRequest(asAdmin, { ...decision, userId, role: role as VerifiableRole });
    } else {
      return badRequest('Invalid request.');
    }
  } catch (err) {
    if ((err as { message?: string } | null)?.message?.includes('vet_number_taken')) {
      return badRequest('vet_number_taken', 409);
    }
    return serverError('decide verification', err);
  }
  return NextResponse.json({ success: true });
}
