import { businessesFor, pickBusiness } from './doctorRules';
import type { TypedSupabaseClient } from '../client';
import type {
  ProviderOnboardingInput,
  ProviderType,
  ProviderDashboardStats,
  SerialQueueItem,
} from '@pranora/validation';

export type { ProviderDashboardStats, SerialQueueItem };
export * from './doctor';
export * from './doctorRules';
export * from './vetProfile';
export * from './clinicSetup';

// ── Types ───────────────────────────────────────────────────────────────────

export interface ProviderRow {
  id: string;
  owner_user_id: string;
  type: ProviderType;
  name_en: string;
  name_bn: string | null;
  description_en: string | null;
  description_bn: string | null;
  logo_url: string | null;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  trade_license_no: string | null;
  is_government: boolean;
  verification: 'draft' | 'pending' | 'verified' | 'rejected' | 'suspended';
  rating_avg: number;
  rating_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProviderLocationRow {
  id: string;
  provider_id: string;
  name_en: string;
  name_bn: string | null;
  address_en: string;
  address_bn: string | null;
  upazila_id: number | null;
  phone: string;
  is_24h: boolean;
  has_emergency: boolean;
  offers_home_visit: boolean;
  home_visit_radius_km: number | null;
  species_treated: string[];
  photos: string[];
  cancel_cutoff_hours: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RegisterProviderResponse {
  success: boolean;
  providerId: string;
  locationId: string;
  name: string;
  status: string;
}

// ── Client Methods ──────────────────────────────────────────────────────────

/** Register a new provider business together with its opening hours and services */
export async function registerProvider(
  client: TypedSupabaseClient,
  input: ProviderOnboardingInput
): Promise<RegisterProviderResponse> {
  const { data, error } = await (client as any).rpc('register_provider_with_services', {
    p_provider: {
      type: input.type,
      name_en: input.name,
      name_bn: input.nameBn || null,
      phone: input.phone,
      email: input.email || null,
      trade_license_no: input.tradeLicenseNo || null,
      website: input.website || null,
      address_en: input.address,
      address_bn: input.addressBn || null,
      latitude: input.latitude,
      longitude: input.longitude,
      upazila_id: input.upazilaId ?? null,
      is_24h: input.is24h,
      has_emergency: input.hasEmergency,
      offers_home_visit: input.offersHomeVisit,
      cancel_cutoff_hours: input.cancelCutoffHours,
      species_treated: input.speciesTreated,
      hours: input.hours
        .filter((h) => !h.isClosed)
        .map((h) => ({ weekday: h.weekday, open_time: h.openTime, close_time: h.closeTime })),
      documents: input.documents,
    },
    p_services: input.services.map((s) => ({
      service_id: s.serviceId,
      price: s.price,
      duration_min: s.durationMinutes,
    })),
  });

  if (error) throw error;
  return data as RegisterProviderResponse;
}

export interface ServiceOption {
  id: number;
  name_en: string;
  name_bn: string;
}

/** Catalogue services a business can sell; rescue and adoption are not sold. */
export async function listSellableServices(client: TypedSupabaseClient): Promise<ServiceOption[]> {
  const { data, error } = await (client as any)
    .from('services')
    .select('id, name_en, name_bn')
    .eq('is_active', true)
    .not('slug', 'in', '(shelter_intake,rescue_report,list_for_adoption,adopt_pet)')
    .order('sort_order');
  if (error) throw error;
  return data ?? [];
}

/** Fetch provider profile owned by the current authenticated user */
export async function getMyProviderProfile(
  client: TypedSupabaseClient
): Promise<ProviderRow | null> {
  const { data: user } = await client.auth.getUser();
  if (!user.user) return null;

  const { data, error } = await client
    .from('providers' as any)
    .select('*')
    .eq('owner_user_id', user.user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as ProviderRow | null;
}

/** Fetch physical branches/locations owned by a provider */
export async function getMyProviderLocations(
  client: TypedSupabaseClient,
  providerId: string
): Promise<ProviderLocationRow[]> {
  const { data, error } = await client
    .from('provider_locations' as any)
    .select('*')
    .eq('provider_id', providerId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []) as unknown as ProviderLocationRow[];
}

export interface MyClinic {
  provider: ProviderRow;
  location: ProviderLocationRow;
}

/** Every business the signed-in person owns, oldest first. */
async function listMyBusinesses(client: TypedSupabaseClient): Promise<ProviderRow[]> {
  const { data: user } = await client.auth.getUser();
  if (!user.user) return [];

  const { data, error } = await client
    .from('providers' as any)
    .select('*')
    .eq('owner_user_id', user.user.id)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []) as unknown as ProviderRow[];
}

/** The businesses the signed-in person can choose between on the doctor or the shop pages. */
export async function listBusinessesFor(
  client: TypedSupabaseClient,
  kind: 'clinic' | 'shop'
): Promise<ProviderRow[]> {
  return businessesFor(await listMyBusinesses(client), kind);
}

/** The business whose earnings to show. It needs no location. */
export async function getMyBusiness(
  client: TypedSupabaseClient,
  kind: 'clinic' | 'shop',
  chosenId?: string | null
): Promise<ProviderRow | null> {
  const businesses = await listMyBusinesses(client);
  return pickBusiness(businesses, kind, chosenId) ?? businesses[0] ?? null;
}

/** The clinic the person chose (or their first) and its first branch, or null without one. */
export async function getMyClinic(
  client: TypedSupabaseClient,
  chosenId?: string | null
): Promise<MyClinic | null> {
  const provider = pickBusiness(await listMyBusinesses(client), 'clinic', chosenId);
  if (!provider) return null;
  const [location] = await getMyProviderLocations(client, provider.id);
  return location ? { provider, location } : null;
}

/** Start and end of today in Dhaka, where the clinics are, whatever the device clock says. */
function dhakaDay(): { start: Date; end: Date } {
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  return {
    start: new Date(`${date}T00:00:00+06:00`),
    end: new Date(`${date}T23:59:59.999+06:00`),
  };
}

/**
 * PRV-2: Fetch dashboard metric summary for a provider location
 */
export async function getProviderDashboardSummary(
  client: TypedSupabaseClient,
  locationId: string
): Promise<ProviderDashboardStats> {
  const { start: todayStart, end: todayEnd } = dhakaDay();

  const { data: bookings, error } = await client
    .from('bookings' as any)
    .select('id, type, status, serial_no, price, payment_status, starts_at')
    .eq('location_id', locationId)
    .gte('starts_at', todayStart.toISOString())
    .lte('starts_at', todayEnd.toISOString());

  if (error) throw error;
  const list = (bookings ?? []) as any[];

  const todayAppointments = list.filter((b) => b.type === 'slot');
  const serialBookings = list.filter((b) => b.type === 'serial');
  const completed = list.filter((b) => b.status === 'completed');
  const pending = list.filter((b) => b.status === 'pending');

  const todayRevenue = list
    .filter((b) => b.payment_status === 'paid' && b.price != null)
    .reduce((acc, curr) => acc + Number(curr.price || 0), 0);

  const activeSerials = serialBookings.filter((b) =>
    ['pending', 'confirmed', 'in_progress'].includes(b.status)
  );
  const currentServing = activeSerials.find((b) => b.status === 'in_progress')?.serial_no ?? undefined;

  return {
    todayAppointmentsCount: todayAppointments.length,
    activeSerialsCount: activeSerials.length,
    currentServingSerial: currentServing,
    todayRevenue,
    pendingRequestsCount: pending.length,
    completedTodayCount: completed.length,
  };
}

/**
 * PRV-2: Fetch serial queue list for patient live tracking
 */
export async function getProviderSerialQueue(
  client: TypedSupabaseClient,
  locationId: string
): Promise<SerialQueueItem[]> {
  const { start: todayStart, end: todayEnd } = dhakaDay();

  const { data, error } = await client
    .from('bookings' as any)
    .select('id, code, serial_no, status, starts_at, problem_note, pets(name, species)')
    .eq('location_id', locationId)
    .eq('type', 'serial')
    .gte('starts_at', todayStart.toISOString())
    .lte('starts_at', todayEnd.toISOString())
    .in('status', ['pending', 'confirmed', 'in_progress', 'completed'])
    .order('serial_no', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    serialNo: row.serial_no ?? 1,
    bookingId: row.id,
    code: row.code,
    patientName: row.pets?.name || 'Patient',
    species: row.pets?.species || 'Pet',
    status: row.status === 'in_progress' ? 'serving' : row.status === 'completed' ? 'completed' : 'waiting',
    estimatedTime: row.starts_at ? new Date(row.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined,
  }));
}

