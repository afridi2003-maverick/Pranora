/** Shops, clinics, shelters and other businesses that wait for an admin. */

import type { VerificationStatus } from '@pranora/types';
import type { TypedSupabaseClient } from '../client';

/** A shop, clinic, shelter or other business that waits for an admin. */
export type PendingBusiness = {
  id: string;
  type: string;
  name_en: string | null;
  name_bn: string | null;
  phone: string | null;
  trade_license_no: string | null;
  created_at: string;
};

export interface VerifyProviderParams {
  providerId: string;
  action: 'approve' | 'reject';
  adminId: string;
  note?: string;
}

/** Businesses waiting for review, oldest first (admin only). They need no document to be listed. */
export async function listPendingBusinesses(client: TypedSupabaseClient): Promise<PendingBusiness[]> {
  const { data, error } = await client
    .from('providers')
    .select('id, type, name_en, name_bn, phone, trade_license_no, created_at')
    .eq('verification', 'pending')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as PendingBusiness[];
}

/**
 * Approve or reject a business with its waiting documents (admin only). The database notifies its
 * owner. Approving also approves the owner's role, because the dashboard opens only with both.
 */
export async function verifyProvider(
  client: TypedSupabaseClient,
  params: VerifyProviderParams
): Promise<void> {
  const { providerId, action, adminId } = params;
  const newStatus: VerificationStatus = action === 'approve' ? 'verified' : 'rejected';

  const { data, error } = await client
    .from('providers')
    .update({
      verification: newStatus,
      verified_at: action === 'approve' ? new Date().toISOString() : null,
    })
    .eq('id', providerId)
    .select('owner_user_id, type')
    .single();

  if (error) throw error;

  if (action === 'approve') {
    const { error: roleError } = await client
      .from('user_roles')
      .update({ status: newStatus, verified_by: adminId, verified_at: new Date().toISOString() })
      .eq('user_id', data.owner_user_id)
      .eq('role', data.type === 'shelter' ? 'shelter' : 'provider')
      .in('status', ['draft', 'pending', 'rejected']);
    if (roleError) throw roleError;
  }

  const { error: documentError } = await client
    .from('provider_documents')
    .update({ status: newStatus, reviewed_by: adminId })
    .eq('provider_id', providerId)
    .in('status', ['pending', 'draft']);
  if (documentError) throw documentError;
}
