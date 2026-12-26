import { useCallback, useEffect, useState } from 'react';
import {
  buildMapQuery,
  getNearbyCache,
  getNearbyRespondersWithFallback,
  saveNearbyCache,
  searchPlaces,
  type MapQuery,
  type NearbyClinicResult,
  type NearbyResponder,
  type PlaceSearchResult,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import type { Coords } from './useMapLibre';

type PlacesState =
  | { status: 'loading' | 'error'; result: PlaceSearchResult }
  | { status: 'ready' | 'saved'; result: PlaceSearchResult };

const NO_RESULT: PlaceSearchResult = { places: [], radiusKm: 5, expanded: false };

/** Places saved on this device that still answer the question, for when there is no connection. */
function savedPlaces(query: MapQuery, center: Coords): NearbyClinicResult[] {
  const saved = getNearbyCache(center);
  if (!saved) return [];
  if (saved.filterSignature === buildMapQuery(query)) return saved.clinics;
  return query.emergency ? saved.clinics.filter((place) => place.hasEmergency) : [];
}

/** Searches again when the question or the centre changes. `query` is null until it is known. */
export function usePlaces(query: MapQuery | null, center: Coords) {
  const { supabase, isLive } = useSession();
  const [state, setState] = useState<PlacesState>({ status: 'loading', result: NO_RESULT });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!query) return;
    let active = true;
    setState((old) => ({ status: 'loading', result: old.result }));
    searchPlaces(query, center, isLive ? supabase : null)
      .then((result) => {
        if (!active) return;
        if (isLive) {
          saveNearbyCache(result.places, center, result.radiusKm * 1000, buildMapQuery(query));
        }
        setState({ status: 'ready', result });
      })
      .catch((error) => {
        if (!active) return;
        console.error('Nearby search failed:', error);
        const places = isLive ? savedPlaces(query, center) : [];
        setState(
          places.length > 0
            ? { status: 'saved', result: { ...NO_RESULT, places } }
            : { status: 'error', result: NO_RESULT }
        );
      });
    return () => {
      active = false;
    };
  }, [query, center, isLive, supabase, attempt]);

  // Try again by itself when the connection returns
  useEffect(() => {
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [retry]);

  return { ...state, retry };
}

/** Rescuers who agreed to be shown, at about 1 km. Signed-in people only. */
export function useResponders(show: boolean, center: Coords, radiusKm: number): NearbyResponder[] {
  const { supabase, isLive, isAuthenticated } = useSession();
  const [responders, setResponders] = useState<NearbyResponder[]>([]);

  useEffect(() => {
    if (!show || !isAuthenticated) {
      setResponders([]);
      return;
    }
    let active = true;
    getNearbyRespondersWithFallback(
      { ...center, radiusM: radiusKm * 1000 },
      isLive ? supabase : null
    )
      .then((found) => active && setResponders(found))
      .catch((error) => {
        console.error('Responder search failed:', error);
        if (active) setResponders([]);
      });
    return () => {
      active = false;
    };
  }, [show, center, radiusKm, isLive, supabase, isAuthenticated]);

  return responders;
}
