import type { ClinicContactInput, ClinicServiceInput, OpeningPeriod } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';

// Row security lets only the clinic's owner (or an admin) write here.

export interface ClinicServiceRow {
  serviceId: number;
  nameEn: string;
  nameBn: string;
  price: number | null;
  durationMin: number | null;
  isActive: boolean;
}

/** All seven days. A day without a saved period is closed; its hours are only a starting point. */
export async function getOpeningPeriods(
  client: TypedSupabaseClient,
  locationId: string
): Promise<OpeningPeriod[]> {
  const { data, error } = await (client as any)
    .from('location_hours')
    .select('id, weekday, open_time, close_time')
    .eq('location_id', locationId)
    .order('weekday')
    .order('open_time');
  if (error) throw error;
  const saved: OpeningPeriod[] = (data ?? []).map((row: any) => ({
    id: row.id,
    weekday: row.weekday,
    openTime: row.open_time.slice(0, 5),
    closeTime: row.close_time.slice(0, 5),
    isOpen: true,
  }));
  return [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => {
    const day = saved.filter((p) => p.weekday === weekday);
    return day.length
      ? day
      : [{ id: null, weekday, openTime: '09:00', closeTime: '18:00', isOpen: false }];
  });
}

/** Saves the week. Days that closed are removed last, so a failure never leaves the week empty. */
export async function saveOpeningPeriods(
  client: TypedSupabaseClient,
  locationId: string,
  periods: OpeningPeriod[]
): Promise<void> {
  const table = () => (client as any).from('location_hours');
  const toRow = (p: OpeningPeriod) => ({
    location_id: locationId,
    weekday: p.weekday,
    open_time: p.openTime,
    close_time: p.closeTime,
  });
  const kept = periods.filter((p) => p.isOpen && p.id);
  const added = periods.filter((p) => p.isOpen && !p.id);
  const closed = periods.filter((p) => !p.isOpen && p.id).map((p) => p.id);

  if (kept.length) {
    const { error } = await table().upsert(kept.map((p) => ({ id: p.id, ...toRow(p) })));
    if (error) throw error;
  }
  if (added.length) {
    const { error } = await table().upsert(added.map(toRow), {
      onConflict: 'location_id,weekday,open_time',
    });
    if (error) throw error;
  }
  if (closed.length) {
    const { error } = await table().delete().eq('location_id', locationId).in('id', closed);
    if (error) throw error;
  }
}

export async function saveClinicContact(
  client: TypedSupabaseClient,
  locationId: string,
  input: ClinicContactInput
): Promise<void> {
  const { data, error } = await (client as any)
    .from('provider_locations')
    .update(input)
    .eq('id', locationId)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('This clinic could not be changed');
}

/** Every service the clinic has added, also those it does not offer now. */
export async function listClinicServices(
  client: TypedSupabaseClient,
  locationId: string
): Promise<ClinicServiceRow[]> {
  const { data, error } = await (client as any)
    .from('provider_services')
    .select('service_id, price, duration_min, is_active, services(name_en, name_bn)')
    .eq('location_id', locationId)
    .order('service_id');
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    serviceId: row.service_id,
    nameEn: row.services?.name_en ?? '',
    nameBn: row.services?.name_bn ?? '',
    price: row.price == null ? null : Number(row.price),
    durationMin: row.duration_min,
    isActive: row.is_active,
  }));
}

/** Adds a service or changes it. One that is no longer offered stays, because old bookings use it. */
export async function saveClinicService(
  client: TypedSupabaseClient,
  locationId: string,
  input: ClinicServiceInput
): Promise<void> {
  const { error } = await (client as any).from('provider_services').upsert(
    {
      location_id: locationId,
      service_id: input.serviceId,
      price: input.price,
      // The form has one price, so an older price range must not stay behind it
      price_max: null,
      duration_min: input.durationMin,
      is_active: input.isActive,
    },
    { onConflict: 'location_id,service_id' }
  );
  if (error) throw error;
}
