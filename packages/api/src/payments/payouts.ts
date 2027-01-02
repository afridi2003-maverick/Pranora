// packages/api/src/payments/payouts.ts
// Owner: Afridi | Task: PAY-4 (Provider payouts & earnings ledger)

import type { TypedSupabaseClient } from '../client';
import type { PayoutMethod, PayoutStatus } from '@pranora/validation';
import { DOCTOR_PROVIDER_TYPES } from '../provider/doctorRules';

/** Who gets the money: doctors and clinics, or shop owners. */
export type PayoutKind = 'all' | 'clinic' | 'shop';

export interface ProviderEarningsSummary {
  providerId: string;
  grossEarnings: number;
  platformCommission: number;
  netEarnings: number;
  paidOut: number;
  pendingPayout: number;
  availableBalance: number;
  /** Paid in advance for accepted online visits. It can be withdrawn once they are finished. */
  heldEarnings?: number;
  commissionRate: number;
  currency: string;
}

export interface ProviderPayoutItem {
  id: string;
  provider_id: string;
  amount: number;
  commission_deducted: number;
  net_amount: number;
  currency: string;
  status: PayoutStatus;
  payout_method: PayoutMethod;
  account_details: Record<string, any>;
  transaction_reference: string | null;
  processed_at: string | null;
  notes: string | null;
  created_at: string;
  /** The last change of the row. */
  updated_at?: string;
  provider_name?: string | null;
}

export interface RequestPayoutParams {
  providerId: string;
  amount: number;
  method: PayoutMethod;
  accountDetails: {
    accountNumber: string;
    accountHolderName?: string;
    bankName?: string;
    branchName?: string;
    routingNumber?: string;
  };
  notes?: string;
}

export interface ProcessPayoutParams {
  payoutId: string;
  action: 'completed' | 'rejected' | 'processing';
  reference?: string;
  notes?: string;
}

/**
 * Get provider revenue, commission and withdrawal balance summary.
 */
export async function getProviderEarnings(
  client: TypedSupabaseClient | null,
  providerId: string
): Promise<ProviderEarningsSummary> {
  if (client) {
    const { data, error } = await (client.rpc as any)('get_provider_earnings_summary', {
      p_provider_id: providerId,
    });
    if (error) throw new Error(error.message);
    return data as ProviderEarningsSummary;
  }

  // Demo mode only: summary
  return {
    providerId,
    grossEarnings: 45000,
    platformCommission: 2250,
    netEarnings: 42750,
    paidOut: 25000,
    pendingPayout: 5000,
    availableBalance: 12750,
    commissionRate: 0.05,
    currency: 'BDT',
  };
}

/**
 * Submit a withdrawal/payout request for provider earnings.
 */
export async function requestProviderPayout(
  client: TypedSupabaseClient | null,
  params: RequestPayoutParams
): Promise<{ success: boolean; payoutId: string; message: string }> {
  const { providerId, amount, method, accountDetails, notes } = params;

  if (client) {
    const { data, error } = await (client.rpc as any)('request_provider_payout', {
      p_provider_id: providerId,
      p_amount: amount,
      p_method: method,
      p_account_details: accountDetails,
      p_notes: notes || null,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  return {
    success: true,
    payoutId: `po-${Date.now()}`,
    message: 'Withdrawal request submitted successfully',
  };
}

/**
 * List payouts for a specific provider.
 */
export async function listProviderPayouts(
  client: TypedSupabaseClient | null,
  providerId: string
): Promise<ProviderPayoutItem[]> {
  if (client) {
    const { data, error } = await (client as any)
      .from('provider_payouts')
      .select('*')
      .eq('provider_id', providerId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return (data || []) as ProviderPayoutItem[];
  }

  return [
    {
      id: 'po-001',
      provider_id: providerId,
      amount: 15000,
      commission_deducted: 0,
      net_amount: 15000,
      currency: 'BDT',
      status: 'completed',
      payout_method: 'bkash',
      account_details: { accountNumber: '01711223344' },
      transaction_reference: 'BK-TRN-998811',
      processed_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
      notes: 'Weekly clinic payout disbursed',
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 8).toISOString(),
    },
    {
      id: 'po-002',
      provider_id: providerId,
      amount: 10000,
      commission_deducted: 0,
      net_amount: 10000,
      currency: 'BDT',
      status: 'completed',
      payout_method: 'bank_transfer',
      account_details: {
        accountNumber: '110220330440',
        bankName: 'BRAC Bank PLC',
        branchName: 'Gulshan Branch',
      },
      transaction_reference: 'BB-FT-77221',
      processed_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
      notes: 'Bank BEFTN payout',
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4).toISOString(),
    },
    {
      id: 'po-003',
      provider_id: providerId,
      amount: 5000,
      commission_deducted: 0,
      net_amount: 5000,
      currency: 'BDT',
      status: 'pending',
      payout_method: 'nagad',
      account_details: { accountNumber: '01811998877' },
      transaction_reference: null,
      processed_at: null,
      notes: null,
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    },
  ];
}

/** A doctor is paid through the business they registered, so an admin sees the doctor there. */
export function isDoctorAccount(type: string): boolean {
  return DOCTOR_PROVIDER_TYPES.includes(type);
}

type DoctorName = { user_id: string; full_name_bn: string | null; full_name_en: string | null };

/** The doctors behind these accounts, by the account's owner. */
export async function listAccountDoctors(
  client: TypedSupabaseClient,
  ownerIds: Array<string | null>
): Promise<Map<string, DoctorName>> {
  const ids = [...new Set(ownerIds.filter((id): id is string => !!id))];
  if (ids.length === 0) return new Map();
  const { data, error } = await (client as any)
    .from('vets')
    .select('user_id, full_name_bn, full_name_en')
    .in('user_id', ids);
  if (error) throw new Error(error.message);
  return new Map((data as DoctorName[]).map((doctor) => [doctor.user_id, doctor]));
}

/**
 * List payouts across providers for the admins. `due` is every request whose money was not sent yet.
 */
export async function listAdminPayoutQueue(
  client: TypedSupabaseClient | null,
  options: {
    status?: PayoutStatus | 'all' | 'due';
    kind?: PayoutKind;
    limit?: number;
    offset?: number;
  } = {}
): Promise<ProviderPayoutItem[]> {
  const { status = 'all', kind = 'all', limit = 50, offset = 0 } = options;

  if (client) {
    let query = (client as any)
      .from('provider_payouts')
      .select(`
        *,
        providers!inner ( name_en, name_bn, type, owner_user_id )
      `)
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + limit - 1);

    if (status === 'due') {
      query = query.in('status', ['pending', 'processing']);
    } else if (status !== 'all') {
      query = query.eq('status', status);
    }

    if (kind !== 'all') {
      query = query.in('providers.type', kind === 'shop' ? ['pet_shop'] : DOCTOR_PROVIDER_TYPES);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const doctors = await listAccountDoctors(
      client,
      (data || []).map((row: any) =>
        isDoctorAccount(row.providers?.type) ? row.providers.owner_user_id : null
      )
    );
    return (data || []).map((row: any) => {
      const doctor = isDoctorAccount(row.providers?.type)
        ? doctors.get(row.providers.owner_user_id)
        : undefined;
      return {
        ...row,
        provider_name:
          doctor?.full_name_bn ||
          doctor?.full_name_en ||
          row.providers?.name_bn ||
          row.providers?.name_en ||
          '',
      };
    });
  }

  return [
    {
      id: 'po-adm-001',
      provider_id: 'prv-01',
      amount: 8500,
      commission_deducted: 0,
      net_amount: 8500,
      currency: 'BDT',
      status: 'pending',
      payout_method: 'bkash',
      account_details: { accountNumber: '01712345678' },
      transaction_reference: null,
      processed_at: null,
      notes: 'Request for weekend vaccinations revenue',
      created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
      provider_name: 'সেন্ট্রাল পেট হসপিটাল (Central Pet Hospital)',
    },
    {
      id: 'po-adm-002',
      provider_id: 'prv-02',
      amount: 14000,
      commission_deducted: 0,
      net_amount: 14000,
      currency: 'BDT',
      status: 'processing',
      payout_method: 'bank_transfer',
      account_details: {
        accountNumber: '205012345678',
        bankName: 'Islami Bank Bangladesh PLC',
        branchName: 'Dhanmondi Branch',
      },
      transaction_reference: null,
      processed_at: null,
      notes: 'Corporate clinic bi-weekly payout',
      created_at: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
      provider_name: 'গুলশান ভেট ক্লিনিক (Gulshan Vet Clinic)',
    },
  ];
}

/**
 * Process a payout (Admin approval or completion).
 */
export async function processProviderPayout(
  client: TypedSupabaseClient | null,
  params: ProcessPayoutParams
): Promise<{ success: boolean; payoutId: string; status: string }> {
  const { payoutId, action, reference, notes } = params;

  if (client) {
    const { data, error } = await (client.rpc as any)('process_provider_payout', {
      p_payout_id: payoutId,
      p_action: action,
      p_reference: reference || null,
      p_notes: notes || null,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  return {
    success: true,
    payoutId,
    status: action,
  };
}
