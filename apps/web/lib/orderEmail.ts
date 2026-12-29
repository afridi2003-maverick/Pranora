import type { SupabaseClient } from '@supabase/supabase-js';
import { buildOrderReceiptEmail, buildOrderRefusedEmail } from './authEmailText';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from './smtp';

/** `off`: this server has no email settings. `no_address`: the buyer left no email address. */
export type OrderEmailResult = 'sent' | 'off' | 'no_address' | 'failed';

/**
 * Emails the buyer the receipt, or with a reason the refusal. Never throws, because the decision
 * on the order stands either way. Needs the service key: it reads the buyer's account address.
 */
export async function sendOrderEmail(
  admin: SupabaseClient,
  orderId: string,
  refusedBecause?: string
): Promise<OrderEmailResult> {
  try {
    const smtp = readSmtpConfigFromEnv();
    if (!smtp) return 'off';

    const { data: order, error } = await admin
      .from('orders')
      .select(
        'code, owner_id, guest_email, delivery_fee, total, payment_status, advance_amount, advance_paid_at, shop:providers(name_bn, name_en), items:order_items(quantity, unit_price, product:products(name_bn, name_en))'
      )
      .eq('id', orderId)
      .single<OrderRow>();
    if (error) throw error;

    let to = order.guest_email;
    if (order.owner_id) {
      const account = await admin.auth.admin.getUserById(order.owner_id);
      if (account.error) throw account.error;
      to = account.data.user.email ?? null;
    }
    if (!to) return 'no_address';

    const name = (row: Names | null) => [row?.name_bn, row?.name_en].filter(Boolean).join(' / ');
    const paid =
      order.payment_status === 'paid'
        ? Number(order.total)
        : order.advance_paid_at
          ? Number(order.advance_amount)
          : 0;
    const mail = refusedBecause
      ? buildOrderRefusedEmail({ code: order.code, paid, reason: refusedBecause })
      : buildOrderReceiptEmail({
          code: order.code,
          shop: name(order.shop),
          items: order.items.map((item) => ({
            name: name(item.product),
            quantity: item.quantity,
            unitPrice: Number(item.unit_price),
          })),
          deliveryFee: Number(order.delivery_fee),
          total: Number(order.total),
          paid,
        });
    await sendMailViaSmtp(smtp, { to, ...mail });
  } catch (err) {
    console.error('[orders] email', err instanceof Error ? err.message : err);
    return 'failed';
  }

  if (!refusedBecause) {
    const { error } = await admin
      .from('orders')
      .update({ receipt_sent_at: new Date().toISOString() })
      .eq('id', orderId);
    if (error) console.error('[orders] receipt time', error.message);
  }
  return 'sent';
}

interface Names {
  name_bn: string | null;
  name_en: string | null;
}

interface OrderRow {
  code: string;
  owner_id: string | null;
  guest_email: string | null;
  delivery_fee: number;
  total: number;
  payment_status: string;
  advance_amount: number;
  advance_paid_at: string | null;
  shop: Names | null;
  items: Array<{ quantity: number; unit_price: number; product: Names | null }>;
}
