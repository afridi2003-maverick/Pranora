import type { BookingStatus, BookingType } from '@pranora/validation';
import type { SpeciesType } from '@pranora/types';
import type { TypedSupabaseClient } from '../client';
import type { MedicalRecordRow, VaccinationRow } from '../health';
import { getMyClinic } from './index';
import { isDoctorProviderType, toPage, type Page } from './doctorRules';

// Reads for the doctor dashboard. Row security decides what comes back; the filters
// here only narrow it further.

export interface DoctorWorkplace {
  /** This person's vet profile, when they have one. */
  vetId: string | null;
  /** The clinic they own. Null for a vet who works at someone else's clinic. */
  ownedProviderId: string | null;
  locationId: string | null;
  nameEn: string;
  nameBn: string;
}

/** Where the signed-in doctor works: their own clinic first, otherwise one that employs them. */
export async function getDoctorWorkplace(
  client: TypedSupabaseClient,
  userId: string,
  chosenId?: string | null
): Promise<DoctorWorkplace | null> {
  const [clinic, vet] = await Promise.all([
    getMyClinic(client, chosenId),
    (client as any).from('vets').select('id').eq('user_id', userId).maybeSingle(),
  ]);
  if (vet.error) throw vet.error;
  const vetId: string | null = vet.data?.id ?? null;

  if (
    clinic &&
    (isDoctorProviderType(clinic.provider.type) || clinic.provider.id === chosenId)
  ) {
    return {
      vetId,
      ownedProviderId: clinic.provider.id,
      locationId: clinic.location.id,
      nameEn: clinic.provider.name_en,
      nameBn: clinic.provider.name_bn ?? clinic.provider.name_en,
    };
  }
  if (!vetId) return null;

  const { data, error } = await (client as any)
    .from('location_vets')
    .select('location:provider_locations(id, name_en, name_bn)')
    .eq('vet_id', vetId)
    .order('location_id')
    .limit(1);
  if (error) throw error;
  const location = data?.[0]?.location;
  return {
    vetId,
    ownedProviderId: null,
    locationId: location?.id ?? null,
    nameEn: location?.name_en ?? location?.name_bn ?? '',
    nameBn: location?.name_bn ?? location?.name_en ?? '',
  };
}

export interface DoctorVisit {
  id: string;
  code: string;
  petId: string | null;
  petName: string | null;
  ownerName: string | null;
  serviceNameEn: string | null;
  serviceNameBn: string | null;
  type: BookingType;
  status: BookingStatus;
  startsAt: string | null;
  serialNo: number | null;
  problemNote: string | null;
}

export interface DoctorVisitQuery {
  statuses?: BookingStatus[];
  types?: BookingType[];
  /** ISO times; `from` is included, `to` is not. */
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

/** A clinic owner sees the clinic's visits; an employed vet sees only their own. */
export async function listDoctorVisits(
  client: TypedSupabaseClient,
  workplace: DoctorWorkplace,
  { statuses, types, from, to, page = 0, pageSize = 20 }: DoctorVisitQuery = {}
): Promise<Page<DoctorVisit>> {
  let query = (client as any)
    .from('bookings')
    .select(
      `id, code, pet_id, type, status, starts_at, serial_no, problem_note,
       pet:pets(name), owner:people(full_name),
       provider_service:provider_services(service:services(name_en, name_bn))`
    );

  if (workplace.ownedProviderId && workplace.locationId) {
    query = query.eq('location_id', workplace.locationId);
  } else if (workplace.vetId) {
    query = query.eq('vet_id', workplace.vetId);
  } else {
    return { items: [], hasMore: false };
  }

  if (statuses) query = query.in('status', statuses);
  if (types) query = query.in('type', types);
  if (from) query = query.gte('starts_at', from);
  if (to) query = query.lt('starts_at', to);

  const start = page * pageSize;
  const { data, error } = await query
    .order('starts_at', { ascending: true, nullsFirst: false })
    .order('serial_no', { ascending: true, nullsFirst: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw error;

  return toPage(
    (data ?? []).map((row: any) => ({
      id: row.id,
      code: row.code,
      petId: row.pet_id,
      petName: row.pet?.name ?? null,
      ownerName: row.owner?.full_name ?? null,
      serviceNameEn: row.provider_service?.service?.name_en ?? null,
      serviceNameBn: row.provider_service?.service?.name_bn ?? null,
      type: row.type,
      status: row.status,
      startsAt: row.starts_at,
      serialNo: row.serial_no,
      problemNote: row.problem_note,
    })),
    pageSize
  );
}

export interface DoctorPatient {
  id: string;
  name: string;
  species: SpeciesType;
  gender: string;
  dateOfBirth: string | null;
  weightKg: number | null;
  allergies: string | null;
  records: MedicalRecordRow[];
  vaccinations: VaccinationRow[];
}

/** The newest records and vaccinations shown for a patient. */
const HISTORY_LIMIT = 50;

/** A patient and their history, or null when this person is not treating them. */
export async function getDoctorPatient(
  client: TypedSupabaseClient,
  petId: string
): Promise<DoctorPatient | null> {
  const db = client as any;
  const { data: allowed, error: accessError } = await db.rpc('can_treat_pet', { p_pet_id: petId });
  if (accessError) throw accessError;
  if (!allowed) return null;

  const [pet, records, vaccinations] = await Promise.all([
    db
      .from('pets')
      .select('id, name, species, gender, date_of_birth, weight_kg, allergies')
      .eq('id', petId)
      .maybeSingle(),
    db
      .from('medical_records')
      .select('*, vet:vets(id, name_en:full_name_en, name_bn:full_name_bn), prescriptions(*)')
      .eq('pet_id', petId)
      .order('visit_date', { ascending: false })
      .limit(HISTORY_LIMIT),
    db
      .from('vaccinations')
      .select('*')
      .eq('pet_id', petId)
      .order('due_date', { ascending: false, nullsFirst: false })
      .limit(HISTORY_LIMIT),
  ]);
  const error = pet.error ?? records.error ?? vaccinations.error;
  if (error) throw error;
  if (!pet.data) return null;

  return {
    id: pet.data.id,
    name: pet.data.name,
    species: pet.data.species,
    gender: pet.data.gender,
    dateOfBirth: pet.data.date_of_birth,
    weightKg: pet.data.weight_kg == null ? null : Number(pet.data.weight_kg),
    allergies: pet.data.allergies,
    records: records.data ?? [],
    vaccinations: vaccinations.data ?? [],
  };
}

export interface DoctorOnlineConsult {
  id: string;
  petName: string | null;
  callMode: 'audio' | 'video';
  complaint: string;
  scheduledAt: string;
  feeBdt: number;
  paymentStatus: 'pending' | 'paid' | 'refunded';
  /** The owner is paying online, and the vet cannot accept before this. */
  onlinePaymentUntil?: string | null;
  status: 'pending_payment' | 'confirmed' | 'in_call' | 'completed' | 'cancelled';
}

/** Online consultations booked with this vet, latest first. */
export async function listDoctorOnlineConsults(
  client: TypedSupabaseClient,
  vetId: string,
  { page = 0, pageSize = 20 }: { page?: number; pageSize?: number } = {}
): Promise<Page<DoctorOnlineConsult>> {
  const start = page * pageSize;
  const { data, error } = await (client as any)
    .from('online_consultations')
    .select('id, call_mode, chief_complaint, scheduled_at, fee_bdt, payment_status, online_payment_until, status, pet:pets(name)')
    .eq('vet_id', vetId)
    .order('scheduled_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw error;
  return toPage(
    (data ?? []).map((row: any) => ({
      id: row.id,
      petName: row.pet?.name ?? null,
      callMode: row.call_mode,
      complaint: row.chief_complaint,
      scheduledAt: row.scheduled_at,
      feeBdt: row.fee_bdt,
      paymentStatus: row.payment_status,
      onlinePaymentUntil: row.online_payment_until,
      status: row.status,
    })),
    pageSize
  );
}

/** The vet takes the consultation. The owner pays the fee directly to the vet. */
export async function acceptConsultation(
  client: TypedSupabaseClient,
  consultationId: string
): Promise<void> {
  const { error } = await (client as any).rpc('accept_consultation', {
    p_consultation_id: consultationId,
  });
  if (error) throw error;
}

const ACCEPT_ERRORS = ['consult_not_waiting', 'consult_time_passed', 'consult_payment_started'];

/** The text in dash-work:doctor.accept.errors for a failed accept. */
export function acceptErrorKey(err: unknown): string {
  const message = (err as { message?: string } | null)?.message ?? '';
  return ACCEPT_ERRORS.includes(message) ? message : 'failed';
}
