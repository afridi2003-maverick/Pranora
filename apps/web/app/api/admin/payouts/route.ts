import { NextRequest, NextResponse } from 'next/server';
import { processPayoutSchema } from '@pranora/validation';
import { badRequest, readJsonObject, requireAdmin, serverError, type AdminAuthContext } from '../../../../lib/adminAuth';
import { sendPayoutEmail } from '../../../../lib/payoutEmail';

export const runtime = 'nodejs';

/** Accepts a withdraw request, records that its money was sent, or refuses it. The owner is emailed about the first two. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const parsed = processPayoutSchema.safeParse(await readJsonObject(req));
  if (!parsed.success) return badRequest('Invalid payout details.');
  const { payoutId, action, reference, notes } = parsed.data;
  if (action === 'completed' && !reference?.trim()) return badRequest('reference_required');

  if (action === 'processing') {
    const refusal = await checkAcceptable(ctx, payoutId);
    if (refusal) return refusal;
  }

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

  const email =
    action === 'rejected'
      ? null
      : await sendPayoutEmail(ctx.supabaseAdmin, payoutId, action === 'processing' ? 'accepted' : 'sent');
  return NextResponse.json({ success: true, email });
}

/** A request is accepted once, and only while the business is still owed that much. */
async function checkAcceptable(ctx: AdminAuthContext, payoutId: string): Promise<NextResponse | null> {
  const { data: payout, error } = await ctx.asUser
    .from('provider_payouts')
    .select('provider_id, net_amount, status')
    .eq('id', payoutId)
    .maybeSingle();
  if (error) return serverError('read payout', error);
  if (payout?.status !== 'pending') return badRequest('payout_changed', 409);

  const { data: earnings, error: earningsError } = await ctx.asUser.rpc('get_provider_earnings_summary', {
    p_provider_id: payout.provider_id,
  });
  if (earningsError) return serverError('earnings of the payout', earningsError);
  return earnings.netEarnings - earnings.paidOut < Number(payout.net_amount)
    ? badRequest('insufficient_balance', 422)
    : null;
}
