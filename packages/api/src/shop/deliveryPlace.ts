import type { TypedSupabaseClient } from '../client';

/** Where a buyer's orders go: the district on their profile and their home address. */
export interface SavedDelivery {
  name: string;
  phone: string;
  districtId: number | null;
  home: string;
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
