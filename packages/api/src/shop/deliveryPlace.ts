import type { TypedSupabaseClient } from '../client';

/** Where a buyer's orders go: the district on their profile and their home address. */
export interface SavedDelivery {
  name: string;
  phone: string;
  districtId: number | null;
  home: string;
}

/** Keeps the address given at sign up. Row security lets people write only their own. */
export async function saveDeliveryPlace(
  client: TypedSupabaseClient,
  userId: string,
  { districtId, home }: Pick<SavedDelivery, 'districtId' | 'home'>
): Promise<void> {
  const district = await client.from('profiles').update({ district_id: districtId }).eq('id', userId);
  if (district.error) throw district.error;
  const address = await client
    .from('addresses')
    .insert({ user_id: userId, address_line: home.trim(), is_default: true });
  if (address.error) throw address.error;
}

/** What the checkout can fill in already. */
export async function getSavedDelivery(client: TypedSupabaseClient, userId: string): Promise<SavedDelivery> {
  const [profile, address] = await Promise.all([
    client.from('profiles').select('full_name, phone, district_id').eq('id', userId).maybeSingle(),
    client
      .from('addresses')
      .select('address_line')
      .eq('user_id', userId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1),
  ]);
  if (profile.error) throw profile.error;
  if (address.error) throw address.error;
  return {
    name: profile.data?.full_name ?? '',
    phone: profile.data?.phone ?? '',
    districtId: profile.data?.district_id ?? null,
    home: address.data?.[0]?.address_line ?? '',
  };
}
