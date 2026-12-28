import { validateSSLCommerzPayment, type SslCommerzStore } from '@pranora/api';
import { getSupabaseAdminClient } from './adminAuth';
import { buildOrderConfirmedEmail } from './authEmailText';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from './smtp';

/** The gateway account, or null when online payment is not set up on this server. */
export function getPaymentStore(): SslCommerzStore | null {
  const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD?.trim();
  if (!storeId || !storePassword || storeId.includes('placeholder')) return null;
  return { storeId, storePassword, isSandbox: process.env.SSLCOMMERZ_IS_SANDBOX !== 'false' };
}

/**
 * Marks a payment as paid if SSLCommerz confirms it. Safe to call more than once: the buyer's
 * return and the gateway's own notification both arrive here. Returns the transaction id.
 */
export async function confirmPayment(validationId: string): Promise<string | null> {
  const store = getPaymentStore();
  if (!store) return null;

  const confirmed = await validateSSLCommerzPayment(store, validationId);
  if (!confirmed) return null;

  const { data, error } = await getSupabaseAdminClient().rpc('verify_and_complete_payment', {
    p_gateway_tran_id: confirmed.transactionId,
    p_val_id: validationId,
    p_raw_response: {
      amount: confirmed.amount,
      currency: confirmed.currency,
      bank_tran_id: confirmed.bankTransactionId,
      card_type: confirmed.cardType,
      card_brand: confirmed.cardBrand,
    },
  });
  if (error) throw new Error(error.message);
  // Only the first confirmation names the order, so this is sent once
  if (data?.orderId) await emailGuest(data.orderId, confirmed.amount);
  return confirmed.transactionId;
}

/** Tells a guest that the order is confirmed. The payment stands even when the email fails. */
async function emailGuest(orderId: string, paid: number): Promise<void> {
  try {
    const smtp = readSmtpConfigFromEnv();
    const { data: order } = await getSupabaseAdminClient()
      .from('orders')
      .select('code, total, status, guest_email')
      .eq('id', orderId)
      .maybeSingle();
    if (!smtp || !order?.guest_email || order.status !== 'confirmed') return;
    await sendMailViaSmtp(smtp, {
      to: order.guest_email,
      ...buildOrderConfirmedEmail({ code: order.code, total: Number(order.total), paid }),
    });
  } catch (err) {
    console.error('[payments] order email', err instanceof Error ? err.message : err);
  }
}
