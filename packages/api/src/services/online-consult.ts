export type {
  CreateOnlineConsultInput,
  OnlineConsultMode,
  OnlineConsultStatus,
} from '@pranora/validation';
import { createOnlineConsultSchema } from '@pranora/validation';
import type {
  CreateOnlineConsultInput,
  OnlineConsultMode,
  OnlineConsultStatus,
} from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';

export interface OnlineVetOption {
  vetId: string;
  nameEn: string;
  nameBn: string;
  specialtyEn: string;
  specialtyBn: string;
  clinicName: string;
  feeBdt: number;
  rating: number;
  availableNow: boolean;
}

export interface OnlineConsultation {
  id: string;
  vetId: string;
  vetName: string;
  vetNameEn?: string;
  petId: string;
  petName: string;
  callMode: OnlineConsultMode;
  chiefComplaint: string;
  feeBdt: number;
  paymentStatus: 'pending' | 'paid' | 'refunded';
  transactionId: string;
  scheduledAt: string;
  status: OnlineConsultStatus;
  /** Set when the vet closed it because the owner never joined. */
  ownerAbsentAt?: string | null;
  createdAt: string;
}

async function getAuthenticatedUserId(
  client: TypedSupabaseClient | null | undefined
): Promise<string | null> {
  if (!client) return null;
  try {
    const { data } = await client.auth.getUser();
    return data?.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function listOnlineConsultVets(
  client: TypedSupabaseClient | null
): Promise<OnlineVetOption[]> {
  if (client) {
    const { data, error } = await (client as any)
      .from('vets')
      .select('id, full_name_bn, full_name_en, specialization, consultation_fee')
      .eq('online_consult', true)
      .eq('verification', 'verified')
      .not('consultation_fee', 'is', null)
      .order('consultation_fee', { ascending: true });
    if (error) throw new Error(`Failed to load vets: ${error.message}`);
    return (data ?? []).map((v: any) => ({
      vetId: v.id,
      nameEn: v.full_name_en ?? v.full_name_bn ?? '',
      nameBn: v.full_name_bn ?? v.full_name_en ?? '',
      specialtyEn: v.specialization ?? '',
      specialtyBn: v.specialization ?? '',
      clinicName: '',
      feeBdt: Math.round(Number(v.consultation_fee)),
      rating: 0,
      availableNow: false,
    }));
  }

  return [
    {
      vetId: '550e8400-e29b-41d4-a716-446655440101',
      nameEn: 'Dr. Sumaiya Akter',
      nameBn: 'ডাঃ সুমাইয়া আক্তার',
      specialtyEn: 'Small Animal Medicine',
      specialtyBn: 'ছোট প্রাণী চিকিৎসা',
      clinicName: 'PranoraCare Veterinary Clinic, Dhanmondi',
      feeBdt: 500,
      rating: 4.9,
      availableNow: true,
    },
    {
      vetId: '550e8400-e29b-41d4-a716-446655440102',
      nameEn: 'Dr. Mahbub Rahman',
      nameBn: 'ডাঃ মাহবুব রহমান',
      specialtyEn: 'Feline & Canine Dermatology',
      specialtyBn: 'বিড়াল ও কুকুরের চর্মরোগ',
      clinicName: 'Gulshan Pet Wellness Center',
      feeBdt: 700,
      rating: 4.8,
      availableNow: true,
    },
    {
      vetId: '550e8400-e29b-41d4-a716-446655440103',
      nameEn: 'Dr. Nasrin Sultana',
      nameBn: 'ডাঃ নাসরিন সুলতানা',
      specialtyEn: 'Nutrition & Preventive Care',
      specialtyBn: 'পুষ্টি ও প্রতিরোধমূলক যত্ন',
      clinicName: 'Uttara Vet Care',
      feeBdt: 450,
      rating: 4.7,
      availableNow: false,
    },
  ];
}

export async function createOnlineConsultation(
  client: TypedSupabaseClient | null,
  input: CreateOnlineConsultInput,
  options?: {
    vetName?: string;
    petName?: string;
  }
): Promise<OnlineConsultation> {
  const parsed = createOnlineConsultSchema.parse(input);
  const userId = await getAuthenticatedUserId(client);
  if (client && !userId) throw new Error('Authentication required');

  let createdId = `onl-${Date.now()}`;
  let tranId = `ONL-${Date.now()}`;
  let status: OnlineConsultStatus = 'confirmed';
  let feeBdt = parsed.feeBdt;
  let createdAt = new Date().toISOString();

  if (client) {
    const { data, error } = await (
      client.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: any; error: { message: string } | null }>
    )('create_online_consultation', {
      p_vet_id: parsed.vetId,
      p_pet_id: parsed.petId,
      p_call_mode: parsed.callMode,
      p_chief_complaint: parsed.chiefComplaint,
      p_fee_bdt: parsed.feeBdt,
      p_scheduled_at: parsed.scheduledAt,
    });

    if (error) {
      throw new Error(`Failed to create online consultation: ${error.message}`);
    }
    if (data) {
      createdId = data.id;
      tranId = data.transaction_id ?? tranId;
      status = data.status ?? 'pending_payment';
      feeBdt = data.fee_bdt ?? feeBdt;
      createdAt = data.created_at ?? createdAt;
    }
  }

  return {
    id: createdId,
    vetId: parsed.vetId,
    vetName: options?.vetName ?? 'Dr. Sumaiya Akter',
    petId: parsed.petId,
    petName: options?.petName ?? 'মতি (Moti)',
    callMode: parsed.callMode,
    chiefComplaint: parsed.chiefComplaint,
    feeBdt,
    paymentStatus: 'pending',
    transactionId: tranId,
    scheduledAt: parsed.scheduledAt,
    status,
    createdAt,
  };
}

export async function getMyOnlineConsultations(
  client: TypedSupabaseClient | null
): Promise<OnlineConsultation[]> {
  const userId = await getAuthenticatedUserId(client);
  if (client && !userId) throw new Error('Authentication required');

  if (client) {
    const { data, error } = await (client as any)
      .from('online_consultations')
      .select('*, vet:vets(full_name_bn, full_name_en), pet:pets(name)')
      .eq('owner_user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load online consultations: ${error.message}`);
    }

    return (data ?? []).map((row: any) => ({
      id: row.id,
      vetId: row.vet_id ?? '',
      vetName: row.vet?.full_name_bn ?? row.vet?.full_name_en ?? '',
      vetNameEn: row.vet?.full_name_en ?? undefined,
      petId: row.pet_id ?? '',
      petName: row.pet?.name ?? '',
      callMode: row.call_mode,
      chiefComplaint: row.chief_complaint,
      feeBdt: row.fee_bdt,
      paymentStatus: row.payment_status,
      transactionId: row.transaction_id ?? '',
      scheduledAt: row.scheduled_at,
      status: row.status,
      ownerAbsentAt: row.owner_absent_at,
      createdAt: row.created_at,
    }));
  }

  return [
    {
      id: 'onl-001',
      vetId: '550e8400-e29b-41d4-a716-446655440101',
      vetName: 'Dr. Sumaiya Akter',
      petId: '550e8400-e29b-41d4-a716-446655440201',
      petName: 'মতি (Moti)',
      callMode: 'video',
      chiefComplaint: 'Loss of appetite and mild lethargy since yesterday.',
      feeBdt: 500,
      paymentStatus: 'paid',
      transactionId: 'ONL-20261125-001',
      scheduledAt: new Date(Date.now() + 300 * 1000).toISOString(),
      status: 'confirmed',
      createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    },
  ];
}

/** Unpaid requests any time, paid ones until the call time. Keep in step with cancel_online_consultation. */
export function canCancelConsult(
  consult: Pick<OnlineConsultation, 'status' | 'scheduledAt'>,
  now: number
): boolean {
  if (consult.status === 'pending_payment') return true;
  return consult.status === 'confirmed' && new Date(consult.scheduledAt).getTime() > now;
}

/** True when the fee was paid and an admin now has a refund request. */
export async function cancelOnlineConsultation(
  client: TypedSupabaseClient,
  consultationId: string
): Promise<boolean> {
  const { data, error } = await (client as any).rpc('cancel_online_consultation', {
    p_consultation_id: consultationId,
  });
  if (error) throw error;
  return Boolean(data);
}
