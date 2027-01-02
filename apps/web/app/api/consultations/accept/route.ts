import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  extractBearerToken,
  getSupabaseUserClient,
  isUuid,
  readJsonObject,
  requireAuth,
  serverError,
} from '../../../../lib/adminAuth';
import { sendConsultAcceptedEmail } from '../../../../lib/bookingEmail';

export const runtime = 'nodejs';

/** Reasons the database gives when it refuses, safe to show to the caller. */
const REFUSALS = [
  'consult_not_found',
  'consult_not_waiting',
  'consult_time_passed',
  'consult_not_paid',
  'account_blocked',
];

/** The vet accepts an online consultation, and the pet owner is emailed when and where to join. */
export async function POST(req: NextRequest) {
  const ctx = await requireAuth(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!isUuid(body?.consultationId)) return badRequest('Invalid consultation ID.');
  const { consultationId } = body as { consultationId: string };

  // As the vet, so the database checks their rights itself. It refuses a second time.
  const { error } = await getSupabaseUserClient(extractBearerToken(req) ?? '').rpc(
    'accept_consultation',
    { p_consultation_id: consultationId }
  );
  if (error) {
    return REFUSALS.includes(error.message)
      ? badRequest(error.message, 409)
      : serverError('accept consultation', error);
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || new URL(req.url).origin;
  const email = await sendConsultAcceptedEmail(
    ctx.supabaseAdmin,
    consultationId,
    `${baseUrl}/bn/online-consult`
  );
  return NextResponse.json({ success: true, email });
}
