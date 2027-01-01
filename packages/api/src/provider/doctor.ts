import type { BookingStatus, BookingType } from '@pranora/validation';
import type { SpeciesType } from '@pranora/types';
import type { TypedSupabaseClient } from '../client';
import type { MedicalRecordRow, VaccinationRow } from '../health';
import { getMyClinic } from './index';
import {
  consultPayment,
  isDoctorProviderType,
  newestFirst,
  toPage,
  type Page,
} from './doctorRules';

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

  if (clinic && (isDoctorProviderType(clinic.provider.type) || clinic.provider.id === chosenId)) {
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

export interface WorkplaceContact {
  nameEn: string;
  nameBn: string;
  addressEn: string | null;
  addressBn: string | null;
  phone: string | null;
}

/** Where patients come for an offline visit. */
export async function getWorkplaceContact(
  client: TypedSupabaseClient,
  locationId: string
): Promise<WorkplaceContact | null> {
  const { data, error } = await (client as any)
    .from('provider_locations')
    .select('name_en, name_bn, address_en, address_bn, phone')
    .eq('id', locationId)
    .maybeSingle();
  if (error) throw error;
  return (
    data && {
      nameEn: data.name_en ?? data.name_bn ?? '',
      nameBn: data.name_bn ?? data.name_en ?? '',
      addressEn: data.address_en ?? data.address_bn,
      addressBn: data.address_bn ?? data.address_en,
      phone: data.phone,
    }
  );
}

export interface DoctorVisit {
  id: string;
  code: string;
  petId: string | null;
  petName: string | null;
  ownerName: string | null;
  ownerPhone?: string | null;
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
  /** For finished visits. Otherwise the earliest comes first. */
  latestFirst?: boolean;
  page?: number;
  pageSize?: number;
}

/** A clinic owner sees the clinic's visits; an employed vet sees only their own. */
export async function listDoctorVisits(
  client: TypedSupabaseClient,
  workplace: DoctorWorkplace,
  { statuses, types, from, to, latestFirst = false, page = 0, pageSize = 20 }: DoctorVisitQuery = {}
): Promise<Page<DoctorVisit>> {
  let query = (client as any).from('bookings').select(
    `id, code, pet_id, type, status, starts_at, serial_no, problem_note,
       pet:pets(name), owner:people(full_name, phone),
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
    .order('starts_at', { ascending: !latestFirst, nullsFirst: false })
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
      ownerPhone: row.owner?.phone ?? null,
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

/** Names and phones of the owners this person may see. The view decides who that is. */
async function peopleById(
  client: TypedSupabaseClient,
  ids: string[]
): Promise<Map<string, { full_name: string | null; phone: string | null }>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await (client as any)
    .from('people')
    .select('id, full_name, phone')
    .in('id', [...new Set(ids)]);
  if (error) throw error;
  return new Map((data ?? []).map((row: any) => [row.id, row]));
}

export interface DoctorOnlineConsult {
  id: string;
  petId?: string | null;
  ownerName?: string | null;
  ownerPhone?: string | null;
  petName: string | null;
  callMode: 'audio' | 'video';
  complaint: string;
  scheduledAt: string;
  feeBdt: number;
  paymentStatus: 'pending' | 'paid' | 'refunded';
  /** The owner is paying online, and the vet cannot accept before this. */
  onlinePaymentUntil?: string | null;
  status: 'pending_payment' | 'confirmed' | 'in_call' | 'completed' | 'cancelled';
  /** Set when the vet closed it because the owner never joined. */
  ownerAbsentAt?: string | null;
  /** What the vet wrote during the call. */
  prescriptions?: MedicalRecordRow[];
}

export interface DoctorConsultQuery {
  /** Only this one. */
  id?: string;
  statuses?: DoctorOnlineConsult['status'][];
  /** Also those whose owner never joined. */
  withAbsent?: boolean;
  /** ISO times; `from` is included, `to` is not. */
  from?: string;
  to?: string;
  /** The next one first. Otherwise the latest comes first. */
  soonestFirst?: boolean;
  page?: number;
  pageSize?: number;
}

/** A record without medicines is a note, not a prescription. */
const issuedOnly = (records?: MedicalRecordRow[]) =>
  (records ?? []).filter((record) => record.prescriptions?.length);

/** Online consultations booked with this vet. */
export async function listDoctorOnlineConsults(
  client: TypedSupabaseClient,
  vetId: string,
  {
    id,
    statuses,
    withAbsent = false,
    from,
    to,
    soonestFirst = false,
    page = 0,
    pageSize = 20,
  }: DoctorConsultQuery = {}
): Promise<Page<DoctorOnlineConsult>> {
  const start = page * pageSize;
  let query = (client as any)
    .from('online_consultations')
    .select(
      `id, pet_id, owner_user_id, call_mode, chief_complaint, scheduled_at, fee_bdt,
       payment_status, online_payment_until, status, owner_absent_at, pet:pets(name),
       records:medical_records(*, prescriptions(*))`
    )
    .eq('vet_id', vetId);
  if (id) query = query.eq('id', id);
  if (statuses && withAbsent) {
    query = query.or(`status.in.(${statuses.join(',')}),owner_absent_at.not.is.null`);
  } else if (statuses) query = query.in('status', statuses);
  if (from) query = query.gte('scheduled_at', from);
  if (to) query = query.lt('scheduled_at', to);
  const { data, error } = await query
    .order('scheduled_at', { ascending: soonestFirst })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw error;
  const owners = await peopleById(
    client,
    (data ?? []).map((row: any) => row.owner_user_id)
  );
  return toPage(
    (data ?? []).map((row: any) => ({
      id: row.id,
      petId: row.pet_id,
      petName: row.pet?.name ?? null,
      ownerName: owners.get(row.owner_user_id)?.full_name ?? null,
      ownerPhone: owners.get(row.owner_user_id)?.phone ?? null,
      callMode: row.call_mode,
      complaint: row.chief_complaint,
      scheduledAt: row.scheduled_at,
      feeBdt: row.fee_bdt,
      paymentStatus: row.payment_status,
      onlinePaymentUntil: row.online_payment_until,
      status: row.status,
      ownerAbsentAt: row.owner_absent_at,
      prescriptions: issuedOnly(row.records),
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

/** The vet turns a request down, and its time is free again. */
export async function declineConsultation(
  client: TypedSupabaseClient,
  consultationId: string
): Promise<void> {
  const { error } = await (client as any).rpc('decline_consultation', {
    p_consultation_id: consultationId,
  });
  if (error) throw error;
}

/** The owner never joined. True when the fee was paid online, so an admin decides about it. */
export async function markConsultOwnerAbsent(
  client: TypedSupabaseClient,
  consultationId: string
): Promise<boolean> {
  const { data, error } = await (client as any).rpc('mark_consult_owner_absent', {
    p_consultation_id: consultationId,
  });
  if (error) throw error;
  return Boolean(data);
}

const ABSENT_ERRORS = ['consult_not_open', 'consult_too_early', 'consult_owner_joined'];

/** The text in dash-work:doctor.absent.errors for a failed markConsultOwnerAbsent. */
export function absentErrorKey(err: unknown): string {
  const message = (err as { message?: string } | null)?.message ?? '';
  return ABSENT_ERRORS.includes(message) ? message : 'failed';
}

export interface DoctorPayment {
  id: string;
  kind: 'online' | 'offline';
  petName: string | null;
  ownerName: string | null;
  at: string | null;
  amount: number;
  /** False while the owner still owes the fee to the doctor. */
  isPaid: boolean;
}

export interface DoctorPaymentQuery {
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

/** What finished visits and online consultations brought in, and from whom. Latest first. */
export async function listDoctorPayments(
  client: TypedSupabaseClient,
  workplace: DoctorWorkplace,
  { from, to, page = 0, pageSize = 20 }: DoctorPaymentQuery = {}
): Promise<Page<DoctorPayment>> {
  const { ownedProviderId, locationId, vetId } = workplace;
  const needed = (page + 1) * pageSize + 1;

  const loadVisits = async (): Promise<DoctorPayment[]> => {
    if (!vetId && !(ownedProviderId && locationId)) return [];
    let query = (client as any)
      .from('bookings')
      .select('id, type, starts_at, price, payment_status, pet:pets(name), owner:people(full_name)')
      .eq('status', 'completed')
      .in('payment_status', ['paid', 'pending'])
      .gt('price', 0);
    query =
      ownedProviderId && locationId
        ? query.eq('location_id', locationId)
        : query.eq('vet_id', vetId);
    if (from) query = query.gte('starts_at', from);
    if (to) query = query.lt('starts_at', to);
    const { data, error } = await query
      .order('starts_at', { ascending: false, nullsFirst: false })
      .order('id')
      .limit(needed);
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      kind: row.type === 'online' ? 'online' : 'offline',
      petName: row.pet?.name ?? null,
      ownerName: row.owner?.full_name ?? null,
      at: row.starts_at,
      amount: Number(row.price),
      isPaid: row.payment_status === 'paid',
    }));
  };

  const loadConsults = async (): Promise<DoctorPayment[]> => {
    if (!vetId) return [];
    const { items } = await listDoctorOnlineConsults(client, vetId, {
      statuses: ['completed'],
      from,
      to,
      pageSize: needed,
    });
    return items.filter((c) => c.paymentStatus !== 'refunded').map(consultPayment);
  };

  const [visits, consults] = await Promise.all([loadVisits(), loadConsults()]);
  return toPage(newestFirst([...visits, ...consults]).slice(page * pageSize), pageSize);
}

const ACCEPT_ERRORS = ['consult_not_waiting', 'consult_time_passed', 'consult_payment_started'];

/** The text in dash-work:doctor.accept.errors for a failed accept. */
export function acceptErrorKey(err: unknown): string {
  const message = (err as { message?: string } | null)?.message ?? '';
  return ACCEPT_ERRORS.includes(message) ? message : 'failed';
}
