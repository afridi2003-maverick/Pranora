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
import { sendBookingAcceptedEmail } from '../../../../lib/bookingEmail';

export const runtime = 'nodejs';

/** What the database says when this person cannot accept the booking, or not any more. */
const REFUSED = /Booking not found|Not authorized|Cannot transition|Invalid transition/;

/** The doctor accepts a visit at the clinic, and the pet owner is emailed which clinic to come to. */
export async function POST(req: NextRequest) {
  const ctx = await requireAuth(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!isUuid(body?.bookingId)) return badRequest('Invalid booking ID.');
  const { bookingId } = body as { bookingId: string };

  // As the doctor, so the database checks their rights itself
  const { data, error } = await getSupabaseUserClient(extractBearerToken(req) ?? '').rpc(
    'update_booking_status',
    { p_booking_id: bookingId, p_status: 'confirmed', p_reason: null }
  );
  if (error) {
    return REFUSED.test(error.message)
      ? badRequest('booking_changed', 409)
      : serverError('accept booking', error);
  }

  // Accepting it a second time changes nothing, so it must not send a second email either
  const isNew = (data as { previousStatus?: string } | null)?.previousStatus === 'pending';
  const email = isNew ? await sendBookingAcceptedEmail(ctx.supabaseAdmin, bookingId) : 'already';
  return NextResponse.json({ success: true, email });
}
