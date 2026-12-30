import { NextRequest, NextResponse } from 'next/server';
import { processPayoutSchema } from '@pranora/validation';
import { badRequest, readJsonObject, requireAdmin, serverError } from '../../../../lib/adminAuth';
import { sendPayoutEmail } from '../../../../lib/payoutEmail';

export const runtime = 'nodejs';

/** Records that the money of a payout was sent, or refuses the request. The owner is emailed about the money. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const parsed = processPayoutSchema.safeParse(await readJsonObject(req));
  if (!parsed.success) return badRequest('Invalid payout details.');
  const { payoutId, action, reference, notes } = parsed.data;
  if (action === 'completed' && !reference?.trim()) return badRequest('reference_required');

  // The database checks the admin again, and settles each payout only once
  const { error } = await ctx.asUser.rpc('process_provider_payout', {
    p_payout_id: payoutId,
    p_action: action,
    p_reference: reference?.trim() || null,
    p_notes: notes?.trim() || null,
  });
  if (error) {
    if (error.message.includes('already finalized')) return badRequest('payout_changed', 409);
    if (error.message === 'insufficient_balance') return badRequest('insufficient_balance', 422);
    return serverError('process payout', error);
  }

  const email = action === 'completed' ? await sendPayoutEmail(ctx.supabaseAdmin, payoutId) : null;
  return NextResponse.json({ success: true, email });
}
