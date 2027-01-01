import type { TypedSupabaseClient } from '../client';

/** The hours a vet takes online consultations on one weekday. They are apart from the clinic's. */
export interface OnlineHours {
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  isActive?: boolean;
}

export interface OnlineSlot {
  startsAt: string;
  isAvailable: boolean;
}

/** Only the days that are open. */
export async function getOnlineHours(
  client: TypedSupabaseClient,
  vetId: string
): Promise<OnlineHours[]> {
  const { data, error } = await (client as any)
    .from('online_consult_hours')
    .select('weekday, start_time, end_time, slot_minutes')
    .eq('vet_id', vetId)
    .order('weekday');
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    weekday: row.weekday,
    startTime: row.start_time.slice(0, 5),
    endTime: row.end_time.slice(0, 5),
    slotMinutes: row.slot_minutes,
    isActive: true,
  }));
}

/** Replaces the signed-in vet's online week. Days that are not given are closed. */
export async function saveOnlineHours(
  client: TypedSupabaseClient,
  hours: OnlineHours[]
): Promise<void> {
  const { error } = await (client as any).rpc('save_online_hours', {
    p_hours: hours.map(({ weekday, startTime, endTime, slotMinutes }) => ({
      weekday,
      startTime,
      endTime,
      slotMinutes,
    })),
  });
  if (error) throw error;
}

/** A vet's online times from today (in Dhaka) on, taken ones included. */
export async function getOnlineSlots(
  client: TypedSupabaseClient,
  vetId: string,
  days = 14
): Promise<OnlineSlot[]> {
  const { data, error } = await (client as any).rpc('online_consult_slots', {
    p_vet_id: vetId,
    p_days: days,
  });
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    startsAt: new Date(row.starts_at).toISOString(),
    isAvailable: row.is_available,
  }));
}
