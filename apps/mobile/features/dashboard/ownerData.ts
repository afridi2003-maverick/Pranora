import type { BookingType, TypedSupabaseClient } from '@pranora/api';
import type {
  AdoptionApplicationStatus,
  AnimalReportKind,
  BookingStatus,
  RescueStatus,
  SpeciesType,
} from '@pranora/types';
import { toDhakaDate } from '../../lib/booking';

/**
 * Small reads for the owner's Home, the same as apps/web/features/dashboard-consumer/data.ts.
 * Each asks only for the person's own rows, because row security also lets staff and admins read
 * other people's, and only for the columns shown.
 */

export const ROWS = 5;

interface Names {
  name_en: string | null;
  name_bn: string | null;
}

export interface BookingItem {
  id: string;
  code: string;
  type: BookingType;
  status: BookingStatus;
  starts_at: string | null;
  price: number | null;
  payment_method: string;
  payment_status: string;
  location: (Names & { cancel_cutoff_hours: number | null }) | null;
  provider_service: { service: Names | null } | null;
  pet: { name: string } | null;
}

/** Open bookings from today on, soonest first. Requests without a time come last. */
export async function loadBookings(
  client: TypedSupabaseClient,
  userId: string
): Promise<BookingItem[]> {
  const today = new Date(`${toDhakaDate(Date.now())}T00:00:00+06:00`).toISOString();
  const { data, error } = await client
    .from('bookings' as never)
    .select(
      `id, code, type, status, starts_at, price, payment_method, payment_status,
       location:provider_locations(name_en, name_bn, cancel_cutoff_hours),
       provider_service:provider_services(service:services(name_en, name_bn)),
       pet:pets(name)`
    )
    .eq('owner_id', userId)
    .in('status', ['pending', 'confirmed', 'in_progress'])
    .or(`starts_at.gte.${today},starts_at.is.null`)
    .order('starts_at', { ascending: true, nullsFirst: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as unknown as BookingItem[];
}

export interface VaccineItem {
  id: string;
  name: string;
  due_date: string;
  petName: string;
}

/** Vaccines not given yet, the longest overdue first. */
export async function loadVaccines(
  client: TypedSupabaseClient,
  userId: string
): Promise<VaccineItem[]> {
  const { data, error } = await client
    .from('pets' as never)
    .select('name, vaccinations(id, name, due_date, given_date)')
    .eq('owner_id', userId)
    .is('deleted_at', null);
  if (error) throw error;
  const pets = (data ?? []) as unknown as Array<{
    name: string;
    vaccinations: Array<{
      id: string;
      name: string;
      due_date: string | null;
      given_date: string | null;
    }>;
  }>;
  return pets
    .flatMap((pet) =>
      pet.vaccinations.flatMap(({ id, name, due_date, given_date }) =>
        due_date && !given_date ? [{ id, name, due_date, petName: pet.name }] : []
      )
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export const isOverdue = (vaccine: VaccineItem) => vaccine.due_date < toDhakaDate(Date.now());

export const canBePaid = (booking: BookingItem) =>
  ['pending', 'confirmed'].includes(booking.status) &&
  booking.payment_status !== 'paid' &&
  Number(booking.price) > 0;

/** Cash is paid at the visit, so only bookings meant to be paid online are waiting for money. */
const isWaitingForPayment = (booking: BookingItem) =>
  canBePaid(booking) && booking.payment_method !== 'cash';

/** What cannot wait: today's visits, late vaccines and unfinished payments. */
export function findAttention(bookings: BookingItem[], vaccines: VaccineItem[]) {
  const today = toDhakaDate(Date.now());
  return {
    today: bookings.filter((b) => b.starts_at && toDhakaDate(Date.parse(b.starts_at)) === today),
    unpaid: bookings.filter(isWaitingForPayment),
    overdueVaccines: vaccines.filter(isOverdue).length,
  };
}

export interface OrderItem {
  id: string;
  code: string;
  status: string;
  total: number;
  created_at: string;
}

export async function loadOrders(
  client: TypedSupabaseClient,
  userId: string
): Promise<OrderItem[]> {
  const { data, error } = await client
    .from('orders')
    .select('id, code, status, total, created_at')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false })
    .limit(ROWS);
  if (error) throw error;
  return (data ?? []) as unknown as OrderItem[];
}

export interface ApplicationItem {
  id: string;
  status: AdoptionApplicationStatus;
  created_at: string;
  /** Null once the listing was removed or the animal was adopted by someone else. */
  listing: { title_en: string | null; title_bn: string | null } | null;
}

export async function loadApplications(
  client: TypedSupabaseClient,
  userId: string
): Promise<ApplicationItem[]> {
  const { data, error } = await client
    .from('adoption_applications')
    .select('id, status, created_at, listing:adoption_listings(title_en, title_bn)')
    .eq('applicant_id', userId)
    .order('created_at', { ascending: false })
    .limit(ROWS);
  if (error) throw error;
  return (data ?? []) as unknown as ApplicationItem[];
}

export interface ReportItem {
  id: string;
  kind: AnimalReportKind;
  species: SpeciesType;
  status: RescueStatus;
  created_at: string;
}

export async function loadReports(
  client: TypedSupabaseClient,
  userId: string
): Promise<ReportItem[]> {
  const { data, error } = await client
    .from('animal_reports')
    .select('id, kind, species, status, created_at')
    .eq('reporter_id', userId)
    .order('created_at', { ascending: false })
    .limit(ROWS);
  if (error) throw error;
  return (data ?? []) as unknown as ReportItem[];
}
