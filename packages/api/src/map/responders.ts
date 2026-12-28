import type { SpeciesType } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import { calculateDistanceMeters } from './index.ts';

/**
 * A verified, opt-in rescuer plotted on the map (MAP P3). Location is the
 * grid-snapped (~1 km) approximation returned by the nearby_responders RPC —
 * never the exact base_location. Authenticated callers only.
 */
export interface NearbyResponder {
  rescuer_id: string;
  /** Grid-snapped latitude (~1 km). */
  lat: number;
  /** Grid-snapped longitude (~1 km). */
  lng: number;
  /** Distance from the query point to the snapped marker, in metres. */
  distance_meters: number;
  radius_km: number;
  is_available: boolean;
  species: SpeciesType[];
  display_name: string | null;
  avatar_url: string | null;
  active_cases_count: number;
}

interface NearbyRespondersRpcRow {
  rescuer_id: string;
  approx_lat: number;
  approx_lng: number;
  approx_distance_m: number;
  radius_km: number;
  is_available: boolean;
  species: SpeciesType[];
  display_name: string | null;
  avatar_url: string | null;
  active_cases_count: number;
}

export interface NearbyRespondersParams {
  lat: number;
  lng: number;
  radiusM?: number;
  species?: SpeciesType;
}

/** Grid size used by the nearby_responders RPC (~1 km). Mirrored here so demo
 * markers are snapped the same way live ones are. */
const GRID_DEG = 0.01;

function snap(value: number): number {
  return Math.round(value / GRID_DEG) * GRID_DEG;
}

/**
 * Calls the nearby_responders RPC (authenticated/service_role only) and maps
 * its grid-snapped rows to the map's lat/lng shape. The exact base_location is
 * never returned by the RPC.
 */
export async function findNearbyResponders(
  client: TypedSupabaseClient,
  params: NearbyRespondersParams
): Promise<NearbyResponder[]> {
  const { data, error } = await (client.rpc as unknown as (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: unknown; error: { message: string } | null }>)('nearby_responders', {
    p_lat: params.lat,
    p_lng: params.lng,
    p_radius_m: params.radiusM ?? null,
    p_species: params.species ?? null,
  });

  if (error) {
    throw new Error(`Failed to fetch nearby responders: ${error.message}`);
  }

  const rows = (data ?? []) as NearbyRespondersRpcRow[];
  return rows.map((row) => ({
    rescuer_id: row.rescuer_id,
    lat: Number(row.approx_lat),
    lng: Number(row.approx_lng),
    distance_meters: Number(row.approx_distance_m ?? 0),
    radius_km: Number(row.radius_km),
    is_available: row.is_available,
    species: row.species ?? [],
    display_name: row.display_name ?? null,
    avatar_url: row.avatar_url ?? null,
    active_cases_count: Number(row.active_cases_count ?? 0),
  }));
}

/** Sample opt-in responders for demo mode (no Supabase client). Live mode uses
 * the nearby_responders RPC, which only ever returns grid-snapped locations. */
const SAMPLE_RESPONDERS: Omit<NearbyResponder, 'distance_meters'>[] = [
  {
    rescuer_id: 'responder-sample-1',
    lat: snap(23.7556),
    lng: snap(90.3889),
    radius_km: 5,
    is_available: true,
    species: ['dog', 'cat'],
    display_name: 'Tahmid R.',
    avatar_url: null,
    active_cases_count: 1,
  },
  {
    rescuer_id: 'responder-sample-2',
    lat: snap(23.7401),
    lng: snap(90.3625),
    radius_km: 8,
    is_available: true,
    species: ['cat'],
    display_name: 'Nusrat J.',
    avatar_url: null,
    active_cases_count: 0,
  },
  {
    rescuer_id: 'responder-sample-3',
    lat: snap(23.7689),
    lng: snap(90.4015),
    radius_km: 10,
    is_available: true,
    species: ['dog', 'bird'],
    display_name: 'Rafiq A.',
    avatar_url: null,
    active_cases_count: 2,
  },
];

/**
 * Resolves nearby opt-in responders for the rescue map layer (MAP P3). Live
 * mode calls the authenticated nearby_responders RPC; demo mode (no client)
 * computes distance over SAMPLE_RESPONDERS. Both return only approximate,
 * grid-snapped coordinates.
 */
export async function getNearbyRespondersWithFallback(
  params: NearbyRespondersParams,
  client?: TypedSupabaseClient | null
): Promise<NearbyResponder[]> {
  if (client) return findNearbyResponders(client, params);

  const results: NearbyResponder[] = [];
  for (const responder of SAMPLE_RESPONDERS) {
    if (params.species && !responder.species.includes(params.species)) continue;
    const distanceM = calculateDistanceMeters(params.lat, params.lng, responder.lat, responder.lng);
    if (params.radiusM && distanceM > params.radiusM) continue;
    results.push({ ...responder, distance_meters: distanceM });
  }
  results.sort((a, b) => a.distance_meters - b.distance_meters);
  return results;
}
