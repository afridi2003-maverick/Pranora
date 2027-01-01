export * from './prescriptionRules.ts';
import { listDoctorOnlineConsults } from '../provider/doctor';
import type { TypedSupabaseClient } from '../client';
import type { SpeciesType } from '@pranora/types';
import { digitalPrescriptionSchema, type DigitalPrescriptionInput } from '@pranora/validation';

export type { DigitalPrescriptionInput };

// ── Types ───────────────────────────────────────────────────────────────────

export interface VaccineTemplateRow {
  id: number;
  species: SpeciesType;
  name_bn: string;
  name_en: string;
  first_dose_age_weeks: number;
  repeat_every_days: number | null;
  doses: number;
}

export interface VaccinationRow {
  id: string;
  pet_id: string;
  template_id: number | null;
  name: string;
  due_date: string | null;
  given_date: string | null;
  given_by_vet_id: string | null;
  batch_no: string | null;
  booking_id: string | null;
  certificate_path: string | null;
  created_at: string;
  template?: VaccineTemplateRow | null;
}

export interface RecordVaccinationPayload {
  id: string;
  given_date: string;
  batch_no?: string | null;
  certificate_path?: string | null;
}

export interface AddVaccinationPayload {
  pet_id: string;
  template_id?: number | null;
  name: string;
  due_date?: string | null;
  given_date?: string | null;
  batch_no?: string | null;
  certificate_path?: string | null;
}

// ── HLT-3: Medical Records & Pet Documents Types ────────────────────────────

export interface PrescriptionRow {
  id: string;
  medical_record_id: string;
  medicine: string;
  dosage: string | null;
  frequency: string | null;
  duration_days: number | null;
  instructions: string | null;
}

export type PrescriptionItemInput = Omit<PrescriptionRow, 'id' | 'medical_record_id'>;


export interface MedicalRecordRow {
  id: string;
  pet_id: string;
  booking_id: string | null;
  /** The online consultation during whose call it was written. */
  consultation_id?: string | null;
  rescue_case_id: string | null;
  vet_id: string;
  visit_date: string;
  findings: string | null;
  diagnosis: string | null;
  treatment: string | null;
  notes: string | null;
  attachments: string[];
  created_by: string;
  created_at: string;
  vet?: { id: string; name_en: string; name_bn: string | null } | null;
  prescriptions?: PrescriptionRow[];
}

export interface PetDocumentRow {
  id: string;
  pet_id: string;
  uploaded_by: string;
  title: string | null;
  file_path: string;
  document_date: string | null;
  created_at: string;
  uploader?: { id: string; full_name: string | null } | null;
}

export interface AddMedicalRecordPayload {
  pet_id: string;
  vet_id: string;
  booking_id?: string | null;
  rescue_case_id?: string | null;
  visit_date: string;
  findings?: string | null;
  diagnosis?: string | null;
  treatment?: string | null;
  notes?: string | null;
  attachments?: string[];
  prescriptions?: Omit<PrescriptionRow, 'id' | 'medical_record_id'>[];
}

export interface AddPetDocumentPayload {
  pet_id: string;
  title: string;
  file_path: string;
  document_date?: string | null;
}


// ── API Functions ────────────────────────────────────────────────────────────

/**
 * List vaccine templates, optionally filtered by animal species.
 */
export async function listVaccineTemplates(
  client: TypedSupabaseClient,
  species?: SpeciesType
): Promise<{ data: VaccineTemplateRow[]; error?: string }> {
  let query = client
    .from('vaccine_templates' as never)
    .select('*')
    .order('first_dose_age_weeks', { ascending: true });

  if (species) {
    query = query.eq('species', species) as typeof query;
  }

  const { data, error } = await query;
  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as unknown as VaccineTemplateRow[] };
}

/**
 * List all vaccination records (scheduled + completed) for a pet.
 */
export async function listPetVaccinations(
  client: TypedSupabaseClient,
  petId: string
): Promise<{ data: VaccinationRow[]; error?: string }> {
  const { data, error } = await client
    .from('vaccinations' as never)
    .select(`
      *,
      template:vaccine_templates(*)
    `)
    .eq('pet_id', petId)
    .order('due_date', { ascending: true, nullsFirst: false });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as unknown as VaccinationRow[] };
}

/**
 * Generate schedule for a single template using the database RPC.
 */
export async function generateVaccineSchedule(
  client: TypedSupabaseClient,
  petId: string,
  templateId: number
): Promise<{ success: boolean; error?: string }> {
  const { error } = await client.rpc('generate_vaccine_schedule' as never, {
    p_pet_id: petId,
    p_template_id: templateId,
  } as never);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Auto-generate full vaccination schedule for a pet based on all templates for its species.
 */
export async function autoGenerateSpeciesSchedule(
  client: TypedSupabaseClient,
  petId: string,
  species: SpeciesType
): Promise<{ success: boolean; count: number; error?: string }> {
  const { data: templates, error: fetchErr } = await listVaccineTemplates(client, species);
  if (fetchErr) return { success: false, count: 0, error: fetchErr };

  let count = 0;
  for (const tmpl of templates) {
    const res = await generateVaccineSchedule(client, petId, tmpl.id);
    if (res.success) {
      count++;
    }
  }

  return { success: true, count };
}

/**
 * Record a vaccine dose as administered.
 */
export async function recordVaccination(
  client: TypedSupabaseClient,
  payload: RecordVaccinationPayload
): Promise<{ data: VaccinationRow | null; error?: string }> {
  const { data, error } = await client
    .from('vaccinations' as never)
    .update({
      given_date: payload.given_date,
      batch_no: payload.batch_no ?? null,
      certificate_path: payload.certificate_path ?? null,
    } as never)
    .eq('id', payload.id)
    .select(`*, template:vaccine_templates(*)`)
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as unknown as VaccinationRow };
}

/**
 * Add a custom or manual vaccination record.
 */
export async function addVaccination(
  client: TypedSupabaseClient,
  payload: AddVaccinationPayload
): Promise<{ data: VaccinationRow | null; error?: string }> {
  const { data, error } = await client
    .from('vaccinations' as never)
    .insert(payload as never)
    .select(`*, template:vaccine_templates(*)`)
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as unknown as VaccinationRow };
}

/**
 * Delete a vaccination record.
 */
export async function deleteVaccination(
  client: TypedSupabaseClient,
  id: string
): Promise<{ success: boolean; error?: string }> {
  const { error } = await client
    .from('vaccinations' as never)
    .delete()
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ── HLT-3: Medical History API Functions ─────────────────────────────────────

/**
 * List all vet-written medical records for a pet.
 * Read-only for owners (enforced by RLS).
 */
export async function listMedicalRecords(
  client: TypedSupabaseClient,
  petId: string
): Promise<{ data: MedicalRecordRow[]; error?: string }> {
  const { data, error } = await client
    .from('medical_records' as never)
    .select(`
      *,
      vet:vets(id, name_en:full_name_en, name_bn:full_name_bn),
      prescriptions(*)
    `)
    .eq('pet_id', petId)
    .order('visit_date', { ascending: false });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as unknown as MedicalRecordRow[] };
}

/**
 * Add a medical record (vet-only via RLS).
 */
export async function addMedicalRecord(
  client: TypedSupabaseClient,
  { prescriptions, ...recordPayload }: AddMedicalRecordPayload
): Promise<{ data: MedicalRecordRow | null; error?: string }> {
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) return { data: null, error: 'Authentication required' };

  // The record is always signed by the vet who is logged in, never by the caller's choice.
  const { data: vet, error: vetErr } = await client
    .from('vets' as never)
    .select('id')
    .eq('user_id', auth.user.id)
    .maybeSingle();
  if (vetErr) return { data: null, error: vetErr.message };
  if (!vet) return { data: null, error: 'Only a registered vet can add medical records' };

  const { data: record, error: recordErr } = await client
    .from('medical_records' as never)
    .insert({
      ...recordPayload,
      vet_id: (vet as { id: string }).id,
      created_by: auth.user.id,
    } as never)
    .select(`*, vet:vets(id, name_en:full_name_en, name_bn:full_name_bn)`)
    .single();

  if (recordErr || !record) {
    return { data: null, error: recordErr?.message || 'Failed to insert medical record' };
  }

  const typedRecord = record as unknown as MedicalRecordRow;

  // Insert prescriptions if any
  if (prescriptions && prescriptions.length > 0) {
    const presPayload = prescriptions.map((p) => ({
      ...p,
      medical_record_id: typedRecord.id,
    }));
    const { error: presErr } = await client.from('prescriptions' as never).insert(presPayload as never);
    if (presErr) {
      return { data: typedRecord, error: `Record saved, but its prescriptions were not: ${presErr.message}` };
    }
  }

  return { data: typedRecord };
}

/**
 * List owner-uploaded documents for a pet.
 */
export async function listPetDocuments(
  client: TypedSupabaseClient,
  petId: string
): Promise<{ data: PetDocumentRow[]; error?: string }> {
  const { data, error } = await client
    .from('pet_documents' as never)
    .select(`
      *,
      uploader:people(id, full_name)
    `)
    .eq('pet_id', petId)
    .order('created_at', { ascending: false });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as unknown as PetDocumentRow[] };
}

/**
 * Upload and record an owner document (old report, lab test result).
 */
export async function addPetDocument(
  client: TypedSupabaseClient,
  payload: AddPetDocumentPayload
): Promise<{ data: PetDocumentRow | null; error?: string }> {
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) return { data: null, error: 'Authentication required' };

  const { data, error } = await client
    .from('pet_documents' as never)
    .insert({ ...payload, uploaded_by: auth.user.id } as never)
    .select(`*, uploader:people(id, full_name)`)
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as unknown as PetDocumentRow };
}

/**
 * Delete an owner-uploaded document.
 */
export async function deletePetDocument(
  client: TypedSupabaseClient,
  id: string
): Promise<{ success: boolean; error?: string }> {
  const { error } = await client
    .from('pet_documents' as never)
    .delete()
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * APT-5: Create a digital prescription for a pet consultation (vet only).
 * Creates a medical_record and associated prescription items.
 */
export async function createDigitalPrescription(
  client: TypedSupabaseClient,
  input: DigitalPrescriptionInput
): Promise<{ data: MedicalRecordRow | null; error?: string }> {
  const { data: user } = await client.auth.getUser();
  if (!user.user) {
    return { data: null, error: 'User not authenticated' };
  }

  const parsed = digitalPrescriptionSchema.safeParse(input);
  if (!parsed.success) {
    return { data: null, error: parsed.error.issues[0]?.message || 'Invalid prescription' };
  }
  const rx = parsed.data;

  const vitals = [
    rx.weightKg ? `Weight: ${rx.weightKg} kg` : '',
    rx.temperatureC ? `Temperature: ${rx.temperatureC}°C` : '',
  ].filter(Boolean);
  const notes = [
    rx.notes,
    rx.advice && `Advice: ${rx.advice}`,
    rx.followUpDate && `Follow-up: ${rx.followUpDate}`,
  ].filter(Boolean);

  // 1. Insert medical record
  const { data: record, error: recordError } = await client
    .from('medical_records' as never)
    .insert({
      pet_id: rx.petId,
      booking_id: rx.bookingId || null,
      consultation_id: rx.consultationId || null,
      vet_id: rx.vetId,
      visit_date: rx.visitDate,
      diagnosis: rx.diagnosis,
      findings: [rx.findings, ...vitals].filter(Boolean).join('\n') || null,
      notes: notes.join('\n') || null,
      created_by: user.user.id,
    } as never)
    .select('*')
    .single();

  // The database takes the prescription of an online consultation only during its call
  const reason = (error: { code?: string; message: string }) =>
    rx.consultationId && error.code === '42501' ? 'health:prescription.callOnly' : error.message;

  if (recordError || !record) {
    return { data: null, error: recordError ? reason(recordError) : 'Failed to create medical record' };
  }

  const typedRecord = record as unknown as MedicalRecordRow;

  // 2. Insert prescription items
  const { error: presError } = await client.from('prescriptions' as never).insert(
    rx.medicines.map((m) => ({
      medical_record_id: typedRecord.id,
      medicine: m.medicine,
      dosage: m.dosage || null,
      frequency: m.frequency || null,
      duration_days: m.duration_days || null,
      instructions: m.instructions || null,
    })) as never
  );

  if (presError) {
    // A record without its medicines would look like a finished prescription.
    await client.from('medical_records' as never).delete().eq('id', typedRecord.id);
    return { data: null, error: reason(presError) };
  }

  return { data: typedRecord };
}

export interface PrescriptionVisit {
  /** The booking, or the online consultation when isConsult is set. */
  bookingId: string;
  isConsult?: boolean;
  /** Prescriptions already written in this call. */
  issued?: MedicalRecordRow[];
  bookingCode: string;
  petId: string;
  petName: string;
  species: string;
  ownerName: string;
  clinicName: string;
  clinicPhone: string;
}

export interface PrescribingVet {
  vetId: string;
  nameEn: string;
  nameBn: string | null;
  degrees: string | null;
  bvcRegNo: string | null;
}

/** Consultations have no code of their own, so a prescription shows the start of their id. */
export const consultCode = (id: string) => `ONL-${id.slice(0, 8).toUpperCase()}`;

/**
 * The signed-in vet and the visits they can prescribe for; vet is null for anyone else.
 * An online consultation is listed while its call is on. With a consultationId, only that one is.
 */
export async function getPrescribingContext(
  client: TypedSupabaseClient,
  userId: string,
  consultationId?: string
): Promise<{ vet: PrescribingVet | null; visits: PrescriptionVisit[] }> {
  const { data: vet, error: vetError } = await (client as any)
    .from('vets')
    .select('id, full_name_en, full_name_bn, degrees, bvc_reg_no')
    .eq('user_id', userId)
    .eq('verification', 'verified')
    .maybeSingle();
  if (vetError) throw vetError;
  if (!vet) return { vet: null, visits: [] };

  const [{ data, error }, consults] = await Promise.all([
    consultationId ? { data: [], error: null } : (client as any)
    .from('bookings')
    .select(
      'id, code, pet:pets(id, name, species), owner:people(full_name), location:provider_locations(name_en, name_bn, phone)'
    )
    .neq('owner_id', userId)
    .in('status', ['confirmed', 'in_progress', 'completed'])
    .not('pet_id', 'is', null)
    .order('starts_at', { ascending: false, nullsFirst: false })
    .limit(50),
    listDoctorOnlineConsults(client, vet.id, {
      statuses: consultationId ? ['confirmed', 'in_call'] : ['in_call'],
      id: consultationId,
      pageSize: 50,
    }),
  ]);
  if (error) throw error;
  const petIds = consults.items.flatMap((c) => c.petId ?? []);
  const { data: consultPets, error: petsError } = petIds.length
    ? await (client as any).from('pets').select('id, name, species').in('id', petIds)
    : { data: [], error: null };
  if (petsError) throw petsError;
  const petById = new Map<string, any>((consultPets ?? []).map((pet: any) => [pet.id, pet]));

  return {
    vet: {
      vetId: vet.id,
      nameEn: vet.full_name_en,
      nameBn: vet.full_name_bn,
      degrees: vet.degrees,
      bvcRegNo: vet.bvc_reg_no,
    },
    visits: [
      ...consults.items.flatMap((c) => {
        const pet = petById.get(c.petId ?? '');
        if (!pet) return [];
        return {
          bookingId: c.id,
          isConsult: true,
          issued: c.prescriptions,
          bookingCode: consultCode(c.id),
          petId: pet.id,
          petName: pet.name,
          species: pet.species,
          ownerName: c.ownerName ?? '',
          clinicName: '',
          clinicPhone: '',
        };
      }),
      ...(data ?? [])
      .filter((b: any) => b.pet)
      .map((b: any) => ({
        bookingId: b.id,
        bookingCode: b.code,
        petId: b.pet.id,
        petName: b.pet.name,
        species: b.pet.species,
        ownerName: b.owner?.full_name ?? '',
        clinicName: b.location?.name_en ?? b.location?.name_bn ?? '',
        clinicPhone: b.location?.phone ?? '',
      })),
    ],
  };
}

/**
 * APT-5: Get digital prescription by booking ID.
 */
export async function getPrescriptionByBooking(
  client: TypedSupabaseClient,
  bookingId: string
): Promise<{ data: MedicalRecordRow | null; error?: string }> {
  const { data, error } = await client
    .from('medical_records' as never)
    .select(`
      *,
      vet:vets(id, bvc_reg_no, full_name_en, full_name_bn),
      pet:pets(id, name, species, breed_other, date_of_birth, breed:breeds(name_en, name_bn)),
      prescriptions(*)
    `)
    .eq('booking_id', bookingId)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  return { data: data as unknown as MedicalRecordRow | null };
}

