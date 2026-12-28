import type { VetProfileInput } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import { storePhotos } from '../photos';

export interface MyVetProfile {
  id: string;
  nameEn: string;
  nameBn: string | null;
  bvcRegNo: string | null;
  degrees: string | null;
  specialization: string | null;
  experienceYears: number | null;
  photoUrl: string | null;
  consultationFee: number | null;
  onlineConsult: boolean;
}

/** The signed-in vet's public profile, or null until an admin has approved them. */
export async function getMyVetProfile(
  client: TypedSupabaseClient,
  userId: string
): Promise<MyVetProfile | null> {
  const { data, error } = await (client as any)
    .from('vets')
    .select(
      'id, full_name_en, full_name_bn, bvc_reg_no, degrees, specialization, experience_years, photo_url, consultation_fee, online_consult'
    )
    .eq('user_id', userId)
    .eq('verification', 'verified')
    .maybeSingle();
  if (error) throw error;
  return (
    data && {
      id: data.id,
      nameEn: data.full_name_en,
      nameBn: data.full_name_bn,
      bvcRegNo: data.bvc_reg_no,
      degrees: data.degrees,
      specialization: data.specialization,
      experienceYears: data.experience_years,
      photoUrl: data.photo_url,
      consultationFee: data.consultation_fee == null ? null : Number(data.consultation_fee),
      onlineConsult: data.online_consult,
    }
  );
}

/** Saves the vet's own details. The BVC number, the approval and an existing name stay as they are. */
export async function saveMyVetProfile(
  client: TypedSupabaseClient,
  input: VetProfileInput
): Promise<void> {
  const [photo] = await storePhotos(client, input.photo_url ? [input.photo_url] : []);
  const { error } = await (client as any).rpc('save_my_vet_profile', {
    p_full_name_bn: input.full_name_bn,
    p_degrees: input.degrees,
    p_specialization: input.specialization,
    p_experience_years: input.experience_years,
    p_consultation_fee: input.consultation_fee,
    p_online_consult: input.online_consult,
    p_photo_url: photo ?? null,
  });
  if (error) throw error;
}

export interface ClinicDoctor {
  id: string;
  nameEn: string;
  nameBn: string | null;
  bvcRegNo: string | null;
  specialization: string | null;
}

const DOCTOR_COLUMNS = 'id, full_name_en, full_name_bn, bvc_reg_no, specialization';

const toClinicDoctor = (row: any): ClinicDoctor => ({
  id: row.id,
  nameEn: row.full_name_en,
  nameBn: row.full_name_bn,
  bvcRegNo: row.bvc_reg_no,
  specialization: row.specialization,
});

/** The verified doctors who work at a clinic. */
export async function listClinicDoctors(
  client: TypedSupabaseClient,
  locationId: string
): Promise<ClinicDoctor[]> {
  const { data, error } = await (client as any)
    .from('location_vets')
    .select(`vet:vets!inner(${DOCTOR_COLUMNS})`)
    .eq('location_id', locationId)
    .order('vet_id');
  if (error) throw error;
  return (data ?? []).map((row: any) => toClinicDoctor(row.vet));
}

/** The verified doctor with this BVC number, in any letter case, or null. */
export async function findDoctorByNumber(
  client: TypedSupabaseClient,
  bvcRegNo: string
): Promise<ClinicDoctor | null> {
  const { data, error } = await (client as any)
    .from('vets')
    .select(DOCTOR_COLUMNS)
    .ilike('bvc_reg_no', bvcRegNo.trim().replace(/\*/g, '').replace(/[\\%_]/g, '\\$&'))
    .eq('verification', 'verified')
    .limit(1);
  if (error) throw error;
  return data?.[0] ? toClinicDoctor(data[0]) : null;
}

/** Adds a doctor to the clinic. Only its owner may; adding someone twice changes nothing. */
export async function addClinicDoctor(
  client: TypedSupabaseClient,
  locationId: string,
  vetId: string
): Promise<void> {
  const { error } = await (client as any)
    .from('location_vets')
    .insert({ location_id: locationId, vet_id: vetId });
  if (error && error.code !== '23505') throw error;
}

/** Takes a doctor off the clinic. Visits already booked with them stay. */
export async function removeClinicDoctor(
  client: TypedSupabaseClient,
  locationId: string,
  vetId: string
): Promise<void> {
  const { data, error } = await (client as any)
    .from('location_vets')
    .delete()
    .eq('location_id', locationId)
    .eq('vet_id', vetId)
    .select('vet_id');
  if (error) throw error;
  if (!data?.length) throw new Error('This doctor could not be removed');
}
