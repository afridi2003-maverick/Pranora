import { NextRequest, NextResponse } from 'next/server';
import { confirmPayment } from '../../../../lib/onlinePayments';

export const runtime = 'nodejs';

/**
 * SSLCommerz sends the buyer back here with a form post, which a page cannot receive. The
 * payment is checked with the gateway, then the buyer sees the result as the database has it.
 */
export async function POST(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const locale = params.get('locale') === 'en' ? 'en' : 'bn';
  const result = params.get('result');
  const form = await req.formData().catch(() => null);
  const validationId = form?.get('val_id');

  if (result === 'success' && typeof validationId === 'string' && validationId) {
    try {
      await confirmPayment(validationId);
    } catch (err) {
      // The gateway's own notification will try again; the page shows it as still pending
      console.error('[payments] return', err instanceof Error ? err.message : err);
    }
  }

  const query = new URLSearchParams({
    tran_id: params.get('ref') ?? '',
    result: result === 'success' || result === 'cancelled' ? result : 'failed',
  });
  // Relative, so the buyer always stays on the site they came from
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/${locale}/checkout/callback?${query}` },
  });
}
