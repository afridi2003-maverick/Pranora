import {
  buildBookingUrl,
  buildShopDeepLink,
  type MapLayer,
  type NearbyClinicResult,
} from '@pranora/api';
import { Hotel, HousePlus, Scissors, ShoppingBag, Stethoscope, type LucideIcon } from '@pranora/ui';

export const LAYER_ICONS: Record<MapLayer, LucideIcon> = {
  vet: Stethoscope,
  grooming: Scissors,
  shop: ShoppingBag,
  boarding: Hotel,
  shelter: HousePlus,
};

export function layerOf(place: NearbyClinicResult): MapLayer {
  if (place.type === 'pet_shop') return 'shop';
  if (place.type === 'groomer') return 'grooming';
  if (place.type === 'boarding' || place.type === 'shelter') return place.type;
  return 'vet';
}

export interface PlaceLinks {
  /** Page with more about the place, if there is one. */
  detail: string | null;
  /** Booking or ordering, if the place offers it. */
  action: { href: string; label: 'book' | 'order' } | null;
}

/** Where a card leads. Paths have no language in front. */
export function placeLinks(place: NearbyClinicResult, name: string): PlaceLinks {
  const layer = layerOf(place);
  if (layer === 'shop') {
    const href = buildShopDeepLink(place.providerId, name);
    return { detail: href, action: { href, label: 'order' } };
  }
  // The made-up demo salons and hotels have no page of their own
  if (place.locationId.startsWith('sample-')) {
    return {
      detail: null,
      action: layer === 'shelter' ? null : { href: `/services/${layer}`, label: 'book' },
    };
  }
  return {
    detail: `/clinics/${place.locationId}`,
    action:
      layer === 'shelter'
        ? null
        : { href: buildBookingUrl({ locationId: place.locationId }), label: 'book' },
  };
}
