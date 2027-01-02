import type { SupabaseClient } from '@supabase/supabase-js';
import { buildPayoutAcceptedEmail, buildPayoutSentEmail } from './authEmailText.ts';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from './smtp.ts';

/** `off`: this server has no email settings. `no_address`: the owner's account has no email. */
export type PayoutEmailResult = 'sent' | 'off' | 'no_address' | 'failed';

interface PayoutRow {
  net_amount: number;
  payout_method: string;
  account_details: { accountNumber?: string } | null;
  transaction_reference: string | null;
  provider: { name_bn: string | null; name_en: string | null; owner_user_id: string | null } | null;
}

/**
 * Tells the doctor or shop owner that their request was accepted, or that their money was sent. Never
 * throws, because the payout stands either way. Needs the service key: it reads the owner's account address.
 */
export async function sendPayoutEmail(
  admin: SupabaseClient,
  payoutId: string,
  event: 'accepted' | 'sent',
  { smtp = readSmtpConfigFromEnv(), send = sendMailViaSmtp } = {}
): Promise<PayoutEmailResult> {
  if (!smtp) return 'off';
  try {
    const { data: payout, error } = await admin
      .from('provider_payouts')
      .select(
        'net_amount, payout_method, account_details, transaction_reference, provider:providers(name_bn, name_en, owner_user_id)'
      )
      .eq('id', payoutId)
      .single<PayoutRow>();
    if (error) throw error;
    if (!payout.provider?.owner_user_id) return 'no_address';

    const account = await admin.auth.admin.getUserById(payout.provider.owner_user_id);
    if (account.error) throw account.error;
    const to = account.data.user.email;
    if (!to) return 'no_address';

    const facts = {
      business: [payout.provider.name_bn, payout.provider.name_en].filter(Boolean).join(' / '),
      amount: Number(payout.net_amount),
      method: payout.payout_method,
      accountNumber: payout.account_details?.accountNumber ?? '',
    };
    await send(smtp, {
      to,
      ...(event === 'accepted'
        ? buildPayoutAcceptedEmail(facts)
        : buildPayoutSentEmail({ ...facts, reference: payout.transaction_reference ?? '' })),
    });
    return 'sent';
  } catch (err) {
    console.error('[payouts] email', err instanceof Error ? err.message : err);
    return 'failed';
  }
}
