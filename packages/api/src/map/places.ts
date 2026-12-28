import type { ProviderType, SpeciesType } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import {
  calculateDistanceMeters,
  getNearbyClinicsWithFallback,
  getNearbyShopsWithFallback,
  type NearbyClinicResult,
} from './index.ts';

/** What the web map can show. One kind of place at a time (MAP-10). */
export const MAP_LAYERS = ['vet', 'grooming', 'shop', 'boarding', 'shelter'] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];

const LAYER_TYPES: Record<Exclude<MapLayer, 'vet' | 'shop'>, ProviderType> = {
  grooming: 'groomer',
  boarding: 'boarding',
  shelter: 'shelter',
};

export interface PlaceFilters {
  openNow: boolean;
  open24h: boolean;
  homeVisit: boolean;
  ownership: 'all' | 'govt' | 'private';
  species: SpeciesType | null;
  maxFee: number | null;
  /** Null: start near and look further away when little is found. */
  radiusKm: number | null;
}

export const NO_PLACE_FILTERS: PlaceFilters = {
  openNow: false,
  open24h: false,
  homeVisit: false,
  ownership: 'all',
  species: null,
  maxFee: null,
  radiusKm: null,
};

export interface MapQuery {
  layer: MapLayer;
  /** Vets that are open now and take emergencies. Overrules the layer and the filters. */
  emergency: boolean;
  filters: PlaceFilters;
}

export interface PlaceSearchResult {
  places: NearbyClinicResult[];
  radiusKm: number;
  /** True when the search had to go further than the first distance. */
  expanded: boolean;
}

const AUTO_RADIUS_KM = [5, 20, 50];
const ENOUGH_PLACES = 3;

/** Made-up places for demo mode. Live mode only shows verified providers. */
const SAMPLE_PLACES: Array<Omit<NearbyClinicResult, 'distanceM'>> = [
  samplePlace('groomer', 'fluffy', 'ফ্লাফি গ্রুমিং স্টুডিও', 'Fluffy Grooming Studio', 'লালমাটিয়া, ঢাকা', 'Lalmatia, Dhaka', 23.7556, 90.3691),
  samplePlace('groomer', 'clean-paws', 'ক্লিন পজ গ্রুমিং', 'Clean Paws Grooming', 'বনানী, ঢাকা', 'Banani, Dhaka', 23.7937, 90.4043),
  samplePlace('boarding', 'happy-tails', 'হ্যাপি টেইলস পেট হোটেল', 'Happy Tails Pet Hotel', 'মোহাম্মদপুর, ঢাকা', 'Mohammadpur, Dhaka', 23.7612, 90.3601),
  samplePlace('shelter', 'asha', 'আশা প্রাণী আশ্রয়', 'Asha Animal Shelter', 'মিরপুর, ঢাকা', 'Mirpur, Dhaka', 23.8041, 90.3625),
];

function samplePlace(
  type: ProviderType,
  id: string,
  nameBn: string,
  nameEn: string,
  addressBn: string,
  addressEn: string,
  lat: number,
  lng: number
): Omit<NearbyClinicResult, 'distanceM'> {
  return {
    locationId: `sample-${id}`,
    providerId: `sample-provider-${id}`,
    nameBn,
    nameEn,
    addressBn,
    addressEn,
    phone: null,
    type,
    isGovernment: false,
    is24h: false,
    hasEmergency: false,
    offersHomeVisit: false,
    isOpenNow: true,
    ratingAvg: 0,
    ratingCount: 0,
    feeFrom: null,
    lat,
    lng,
  };
}

async function findWithin(
  query: MapQuery,
  center: { lat: number; lng: number },
  radiusKm: number,
  client: TypedSupabaseClient | null
): Promise<NearbyClinicResult[]> {
  const { layer, emergency, filters } = query;
  const base = { ...center, radiusM: radiusKm * 1000, limit: 50 };

  if (emergency) {
    return getNearbyClinicsWithFallback({ ...base, emergency: true, openNow: true }, client);
  }
  const near = { ...base, openNow: filters.openNow };
  if (layer === 'shop') return getNearbyShopsWithFallback(near, client);
  if (layer !== 'vet') {
    const type = LAYER_TYPES[layer];
    if (client) return getNearbyClinicsWithFallback({ ...near, types: [type] }, client);
    return SAMPLE_PLACES.filter((place) => place.type === type)
      .map((place) => ({
        ...place,
        distanceM: calculateDistanceMeters(center.lat, center.lng, place.lat, place.lng),
      }))
      .filter((place) => place.distanceM <= near.radiusM)
      .sort((a, b) => a.distanceM - b.distanceM);
  }

  const vets = await getNearbyClinicsWithFallback(
    {
      ...near,
      homeVisit: filters.homeVisit,
      species: filters.species ?? undefined,
      maxFee: filters.maxFee ?? undefined,
    },
    client
  );
  return vets.filter(
    (vet) =>
      (!filters.open24h || vet.is24h) &&
      (filters.ownership === 'all' || vet.isGovernment === (filters.ownership === 'govt'))
  );
}

/** Finds places around a point, nearest first. Without a chosen distance it widens the search (MAP-8). */
export async function searchPlaces(
  query: MapQuery,
  center: { lat: number; lng: number },
  client: TypedSupabaseClient | null
): Promise<PlaceSearchResult> {
  const chosen = query.emergency ? null : query.filters.radiusKm;
  const steps = chosen === null ? AUTO_RADIUS_KM : [chosen];
  let result: PlaceSearchResult = { places: [], radiusKm: steps[0]!, expanded: false };
  for (const [index, radiusKm] of steps.entries()) {
    result = { places: await findWithin(query, center, radiusKm, client), radiusKm, expanded: index > 0 };
    if (result.places.length >= ENOUGH_PLACES) break;
  }
  return result;
}

/** How many filters are switched on. */
export function countPlaceFilters(filters: PlaceFilters): number {
  return (Object.keys(NO_PLACE_FILTERS) as Array<keyof PlaceFilters>).filter(
    (key) => filters[key] !== NO_PLACE_FILTERS[key]
  ).length;
}

const FILTER_SPECIES: readonly string[] = ['dog', 'cat', 'bird', 'rabbit'];
const isOn = (value: string | null) => value === '1' || value === 'true';

function positiveNumber(value: string | null, max: number): number | null {
  const number = Number(value);
  return value && number > 0 && number <= max ? number : null;
}

/** Reads the address of the map page, such as `/map?emergency=true` or `/map?service=grooming`. */
export function parseMapQuery(search: string): MapQuery {
  const params = new URLSearchParams(search);
  const service = params.get('service');
  const govt = params.get('govt');
  const species = params.get('species');
  return {
    layer: MAP_LAYERS.find((layer) => layer === service) ?? 'vet',
    emergency: isOn(params.get('emergency')),
    filters: {
      openNow: isOn(params.get('open')),
      open24h: isOn(params.get('open24')),
      homeVisit: isOn(params.get('homeVisit')) || service === 'home_visit',
      ownership: govt === 'govt' || govt === 'private' ? govt : 'all',
      species: species && FILTER_SPECIES.includes(species) ? (species as SpeciesType) : null,
      maxFee: positiveNumber(params.get('maxFee'), 100_000),
      radiusKm: positiveNumber(params.get('radius'), 50),
    },
  };
}

/** The opposite of parseMapQuery. The person's own location never goes into the address. */
export function buildMapQuery({ layer, emergency, filters }: MapQuery): string {
  if (emergency) return '?emergency=true';
  const params = new URLSearchParams();
  if (layer !== 'vet') params.set('service', layer);
  if (filters.openNow) params.set('open', '1');
  if (filters.open24h) params.set('open24', '1');
  if (filters.homeVisit) params.set('homeVisit', '1');
  if (filters.ownership !== 'all') params.set('govt', filters.ownership);
  if (filters.species) params.set('species', filters.species);
  if (filters.maxFee !== null) params.set('maxFee', String(filters.maxFee));
  if (filters.radiusKm !== null) params.set('radius', String(filters.radiusKm));
  const text = params.toString();
  return text ? `?${text}` : '';
}
