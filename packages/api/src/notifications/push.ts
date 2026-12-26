import type { TypedSupabaseClient } from '../client';

export interface PushDevice {
  endpoint: string;
  p256dh: string;
  authKey: string;
}

/** Kinds of push a person can switch off. Bookings, calls and urgent rescues always arrive. */
export interface PushSettings {
  reminders: boolean;
  nearby: boolean;
  announcements: boolean;
}

export const DEFAULT_PUSH_SETTINGS: PushSettings = {
  reminders: true,
  nearby: true,
  announcements: true,
};

/** Sends this person's notifications to a browser. It stops getting anyone else's. */
export async function savePushDevice(
  client: TypedSupabaseClient,
  device: PushDevice
): Promise<void> {
  const { error } = await client.rpc('save_push_device', {
    p_endpoint: device.endpoint,
    p_p256dh: device.p256dh,
    p_auth_key: device.authKey,
  });
  if (error) throw error;
}

/** The same for a phone. Its Expo token is the whole address: Expo encrypts the message, so there are no keys. */
export async function savePushPhone(client: TypedSupabaseClient, token: string): Promise<void> {
  const { error } = await client.rpc('save_push_device', {
    p_endpoint: token,
    // The function takes null here, which the generated types cannot say
    p_p256dh: null as unknown as string,
    p_auth_key: null as unknown as string,
  });
  if (error) throw error;
}

/** Whether this browser or phone gets the signed-in person's notifications. */
export async function hasPushDevice(
  client: TypedSupabaseClient,
  endpoint: string
): Promise<boolean> {
  const { data, error } = await client
    .from('push_devices')
    .select('id')
    .eq('endpoint', endpoint)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function removePushDevice(
  client: TypedSupabaseClient,
  endpoint: string
): Promise<void> {
  const { error } = await client.from('push_devices').delete().eq('endpoint', endpoint);
  if (error) throw error;
}

export async function getPushSettings(
  client: TypedSupabaseClient,
  userId: string
): Promise<PushSettings> {
  const { data, error } = await client
    .from('push_settings')
    .select('reminders, nearby, announcements')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ?? DEFAULT_PUSH_SETTINGS;
}

export async function savePushSettings(
  client: TypedSupabaseClient,
  userId: string,
  settings: PushSettings
): Promise<void> {
  const { error } = await client.from('push_settings').upsert({ user_id: userId, ...settings });
  if (error) throw error;
}
