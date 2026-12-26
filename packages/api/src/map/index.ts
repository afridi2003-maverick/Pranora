import type {
  NearbyClinicsQueryInput,
  NearbyClinicResult,
  ProviderType,
  ShopDelivery,
} from '@pranora/validation';
import { SHOP_PROVIDER_TYPES } from '@pranora/validation';
export type { NearbyClinicResult };
import type { TypedSupabaseClient } from '../client';
import { getAllMockClinics } from '../clinics/mock.ts';

/**
 * Raw row shape returned from the Postgres nearby_clinics function (schema.md §5.2)
 */
export interface NearbyClinicsDbRow {
  location_id: string;
  provider_id: string;
  name_bn: string | null;
  name_en: string | null;
  address_bn: string | null;
  address_en: string | null;
  phone: string | null;
  type: ProviderType;
  is_government: boolean;
  is_24h: boolean;
  has_emergency: boolean;
  offers_home_visit: boolean;
  is_open_now: boolean;
  rating_avg: number;
  rating_count: number;
  fee_from: number | null;
  lat: number;
  lng: number;
  distance_m: number;
}

/**
 * Converts DB snake_case row to TypeScript camelCase object
 */
export function mapNearbyClinicRow(row: NearbyClinicsDbRow): NearbyClinicResult {
  return {
    locationId: row.location_id,
    providerId: row.provider_id,
    nameBn: row.name_bn,
    nameEn: row.name_en,
    addressBn: row.address_bn,
    addressEn: row.address_en,
    phone: row.phone,
    type: row.type,
    isGovernment: row.is_government,
    is24h: row.is_24h,
    hasEmergency: row.has_emergency,
    offersHomeVisit: row.offers_home_visit,
    isOpenNow: row.is_open_now,
    ratingAvg: Number(row.rating_avg ?? 0),
    ratingCount: Number(row.rating_count ?? 0),
    feeFrom: row.fee_from !== null ? Number(row.fee_from) : null,
    lat: Number(row.lat),
    lng: Number(row.lng),
    distanceM: Number(row.distance_m ?? 0),
  };
}

/**
 * Integration Contract 5.2 / MAP-1:
 * Calls the Postgres function nearby_clinics via Supabase RPC.
 */
export async function getNearbyClinics(
  client: TypedSupabaseClient,
  params: NearbyClinicsQueryInput
): Promise<NearbyClinicResult[]> {
  const { data, error } = await (client.rpc as unknown as (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: unknown; error: { message: string } | null }>)(
    'nearby_clinics',
    {
      p_lat: params.lat,
      p_lng: params.lng,
      p_radius_m: params.radiusM ?? 5000,
      p_open_now: params.openNow ?? false,
      p_emergency: params.emergency ?? false,
      p_home_visit: params.homeVisit ?? false,
      p_species: params.species ?? null,
      p_service: params.service ?? null,
      p_max_fee: params.maxFee ?? null,
      p_types: params.types,
      p_limit: params.limit ?? 50,
    }
  );

  if (error) {
    throw new Error(`Failed to fetch nearby clinics: ${error.message}`);
  }

  const rows = (data ?? []) as NearbyClinicsDbRow[];
  return rows.map(mapNearbyClinicRow);
}

/**
 * Resolves nearby clinics using Postgres RPC when available,
 * or calculates over sample clinics when there is no client (demo mode).
 */
export async function getNearbyClinicsWithFallback(
  params: NearbyClinicsQueryInput,
  client?: TypedSupabaseClient | null
): Promise<NearbyClinicResult[]> {
  if (client) return getNearbyClinics(client, params);

  const all = getAllMockClinics();
  const results: NearbyClinicResult[] = [];

  for (const item of all) {
    const loc = item.location;
    const prv = item.provider;
    const dist = calculateDistanceMeters(params.lat, params.lng, loc.lat, loc.lng);

    if (params.radiusM && dist > params.radiusM) {
      // skip outside radius
      continue;
    }
    if (params.openNow && !loc.is24h) {
      // Basic check
      continue;
    }
    if (params.emergency && !loc.hasEmergency) {
      continue;
    }
    if (params.homeVisit && !loc.offersHomeVisit) {
      continue;
    }
    if (params.species && !loc.speciesTreated.includes(params.species)) {
      continue;
    }

    const fee = item.vets[0]?.consultationFee ?? item.services[0]?.price ?? 500;
    if (params.maxFee && fee > params.maxFee) {
      continue;
    }

    results.push({
      locationId: loc.id,
      providerId: prv.id,
      nameBn: prv.nameBn ?? null,
      nameEn: prv.nameEn ?? null,
      addressBn: loc.addressBn,
      addressEn: loc.addressEn,
      phone: loc.phone || prv.phone,
      type: prv.type,
      isGovernment: prv.isGovernment,
      is24h: loc.is24h,
      hasEmergency: loc.hasEmergency,
      offersHomeVisit: loc.offersHomeVisit,
      isOpenNow: loc.is24h || loc.isActive,
      ratingAvg: prv.ratingAvg,
      ratingCount: prv.ratingCount,
      feeFrom: fee,
      lat: loc.lat,
      lng: loc.lng,
      distanceM: dist,
    });
  }

  // Sort by distance ascending
  results.sort((a, b) => a.distanceM - b.distanceM);
  return results.slice(0, params.limit ?? 50);
}

/**
 * Sample pet shops for demo mode (no Supabase client). Real shops come from the
 * same nearby_clinics RPC filtered to pet_shop providers (MAP P1).
 */
const SAMPLE_SHOPS: Omit<NearbyClinicResult, 'distanceM'>[] = [
  {
    locationId: 'shop-sample-1',
    providerId: 'shop-prov-1',
    nameBn: 'পও মার্ট পেট শপ',
    nameEn: 'PawMart Pet Shop',
    addressBn: 'ধানমন্ডি ২৭, ঢাকা',
    addressEn: 'Dhanmondi 27, Dhaka',
    phone: '+8801711000001',
    type: 'pet_shop',
    isGovernment: false,
    is24h: false,
    hasEmergency: false,
    offersHomeVisit: false,
    isOpenNow: true,
    ratingAvg: 4.6,
    ratingCount: 58,
    feeFrom: null,
    lat: 23.7508,
    lng: 90.3738,
  },
  {
    locationId: 'shop-sample-2',
    providerId: 'shop-prov-2',
    nameBn: 'পেট বাজার',
    nameEn: 'Pet Bazaar',
    addressBn: 'মোহাম্মদপুর, ঢাকা',
    addressEn: 'Mohammadpur, Dhaka',
    phone: '+8801711000002',
    type: 'pet_shop',
    isGovernment: false,
    is24h: false,
    hasEmergency: false,
    offersHomeVisit: false,
    isOpenNow: true,
    ratingAvg: 4.3,
    ratingCount: 31,
    feeFrom: null,
    lat: 23.7649,
    lng: 90.3589,
  },
  {
    locationId: 'shop-sample-3',
    providerId: 'shop-prov-3',
    nameBn: 'ক্যাট অ্যান্ড ডগ স্টোর',
    nameEn: 'Cat & Dog Store',
    addressBn: 'গুলশান ১, ঢাকা',
    addressEn: 'Gulshan 1, Dhaka',
    phone: '+8801711000003',
    type: 'pet_shop',
    isGovernment: false,
    is24h: false,
    hasEmergency: false,
    offersHomeVisit: false,
    isOpenNow: false,
    ratingAvg: 4.8,
    ratingCount: 72,
    feeFrom: null,
    lat: 23.7806,
    lng: 90.4152,
  },
];

/**
 * Dhaka metro centre and radius used to pick a shop's delivery tier (MAP P1.5).
 * Shops within the radius get the inside-Dhaka tier, matching how checkout
 * splits ৳60 / 1-2 days (Dhaka) from ৳120 / 2-4 days (outside).
 */
const DHAKA_METRO_CENTER = { lat: 23.8103, lng: 90.4125 };
const DHAKA_METRO_RADIUS_M = 30_000;

/**
 * Derives the delivery summary (fee + ETA window + tier) for a shop from its
 * coordinates, using the area-based model the checkout flow already applies.
 * No per-shop delivery data exists in the database (MAP P1.5).
 */
export function deriveShopDelivery(lat: number, lng: number): ShopDelivery {
  const insideDhaka =
    calculateDistanceMeters(lat, lng, DHAKA_METRO_CENTER.lat, DHAKA_METRO_CENTER.lng) <=
    DHAKA_METRO_RADIUS_M;
  return {
    feeFrom: insideDhaka ? 60 : 120,
    etaMinDays: insideDhaka ? 1 : 2,
    etaMaxDays: insideDhaka ? 2 : 4,
    insideDhaka,
  };
}

/** Attaches the derived delivery summary to a shop-layer result. */
function withShopDelivery(result: NearbyClinicResult): NearbyClinicResult {
  return { ...result, delivery: deriveShopDelivery(result.lat, result.lng) };
}

/**
 * Resolves nearby pet shops. Live mode reuses the type-generalized
 * nearby_clinics RPC with pet_shop provider types; demo mode computes
 * distance over SAMPLE_SHOPS. Each result carries a derived delivery
 * summary (fee + ETA) for the Foodpanda-style shop cards. (MAP P1 / P1.5)
 */
export async function getNearbyShopsWithFallback(
  params: NearbyClinicsQueryInput,
  client?: TypedSupabaseClient | null
): Promise<NearbyClinicResult[]> {
  if (client) {
    const shops = await getNearbyClinics(client, {
      ...params,
      types: SHOP_PROVIDER_TYPES,
      emergency: false,
      homeVisit: false,
      species: undefined,
    });
    return shops.map(withShopDelivery);
  }

  const results: NearbyClinicResult[] = [];
  for (const shop of SAMPLE_SHOPS) {
    const dist = calculateDistanceMeters(params.lat, params.lng, shop.lat, shop.lng);
    if (params.radiusM && dist > params.radiusM) continue;
    if (params.openNow && !shop.isOpenNow) continue;
    results.push(withShopDelivery({ ...shop, distanceM: dist }));
  }
  results.sort((a, b) => a.distanceM - b.distanceM);
  return results.slice(0, params.limit ?? 50);
}

/**
 * Integration Contract 5.1:
 * Checks whether a given provider location is currently open (schema.md §5.1).
 */
export async function isLocationOpen(
  client: TypedSupabaseClient,
  locationId: string,
  at?: string
): Promise<boolean> {
  const { data, error } = await (client.rpc as unknown as (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: unknown; error: { message: string } | null }>)(
    'is_location_open',
    {
      p_location_id: locationId,
      p_at: at ?? new Date().toISOString(),
    }
  );

  if (error) {
    throw new Error(`Failed to check if location is open: ${error.message}`);
  }

  return Boolean(data);
}

/**
 * Generates external Google Maps Directions URL (docs/trd.md §4.3)
 */
export function buildGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/**
 * Builds a deep link into the shop catalog focused on a single provider
 * (MAP P1.5). The path is locale-agnostic; the web app prepends `/${locale}`.
 * The optional display name drives the "ordering from X" banner on the catalog.
 */
export function buildShopDeepLink(providerId: string, shopName?: string | null): string {
  const qs = new URLSearchParams({ provider: providerId });
  if (shopName) qs.set('shop', shopName);
  return `/shop?${qs.toString()}`;
}

/**
 * Generates dialer URL for a given phone number (docs/trd.md §4.3)
 */
export function buildTelUrl(phone: string): string {
  const sanitized = phone.replace(/[^\d+]/g, '');
  return `tel:${sanitized}`;
}

/**
 * Haversine formula for client-side distance calculation (in meters)
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export * from './areas.ts';
export * from './clustering.ts';
export * from './cache.ts';
export * from './responders.ts';
export * from './places.ts';

