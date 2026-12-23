import { NextRequest, NextResponse } from 'next/server';
import { confirmPayment } from '../../../../lib/onlinePayments';

export const runtime = 'nodejs';

/** SSLCommerz's own notification, which arrives even when the buyer closes the page. */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const validationId = form?.get('val_id');
  // Failed and cancelled attempts have nothing to confirm; the buyer can simply try again
  if (typeof validationId !== 'string' || !validationId) return NextResponse.json({ ok: true });

  try {
    const transactionId = await confirmPayment(validationId);
    return NextResponse.json({ ok: transactionId !== null });
  } catch (err) {
    console.error('[payments] ipn', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
