'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { LngLatBounds } from 'maplibre-gl';
import { formatNumber, useLocale } from '@pranora/i18n';
import { clusterMarkers, type ProviderServiceOffering } from '@pranora/api';
import { MapMarker } from './MapMarker';
import { useMapLibre, type Coords } from './useMapLibre';

interface OfferingsMapProps {
  /** The searched place: the person's position or the chosen area. */
  center: Coords;
  offerings: ProviderServiceOffering[];
  selectedId: string | null;
  onSelect: (locationId: string) => void;
}

/** Clinics that offer one service, each pin showing its price. */
export default function OfferingsMap({ center, offerings, selectedId, onSelect }: OfferingsMapProps) {
  const { t, locale } = useLocale();
  const { containerRef, map, failed } = useMapLibre({ center, zoom: 12, insidePage: true });
  const [zoom, setZoom] = useState(12);

  useEffect(() => {
    if (!map) return;
    const handleMoveEnd = () => setZoom(map.getZoom());
    map.on('moveend', handleMoveEnd);
    return () => {
      map.off('moveend', handleMoveEnd);
    };
  }, [map]);

  // Show the searched place and everything found
  useEffect(() => {
    if (!map) return;
    const bounds = new LngLatBounds(center, center);
    offerings.forEach((offering) => bounds.extend(offering));
    map.fitBounds(bounds, { padding: 64, maxZoom: 14, animate: false });
  }, [map, center, offerings]);

  // clusterMarkers counts in 256 px tiles, the map in 512 px ones
  const groups = useMemo(
    () =>
      clusterMarkers(
        offerings.filter((offering) => offering.locationId !== selectedId),
        zoom + 1,
        56
      ),
    [offerings, selectedId, zoom]
  );
  const selected = offerings.find((offering) => offering.locationId === selectedId);

  const pin = (offering: ProviderServiceOffering, isSelected: boolean) => {
    const name = locale === 'bn' ? offering.clinicNameBn : offering.clinicNameEn;
    const price = `৳${formatNumber(offering.price, locale)}`;
    return (
      <MapMarker
        key={offering.locationId}
        map={map!}
        lat={offering.lat}
        lng={offering.lng}
        zIndex={isSelected ? 30 : 10}
      >
        <button
          type="button"
          aria-label={`${name}, ${price}`}
          aria-pressed={isSelected}
          onClick={() => onSelect(offering.locationId)}
          className="relative grid h-12 min-w-[48px] place-items-center rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
        >
          <span
            className={`rounded-pill border-2 border-white px-3 py-1 text-sm font-bold text-white shadow-2 ${
              isSelected ? 'bg-green-800 ring-2 ring-green-ink' : 'bg-green-600'
            }`}
          >
            {price}
          </span>
          {isSelected && (
            <span className="pointer-events-none absolute top-full max-w-[200px] truncate rounded-pill bg-app-card px-3 py-1 text-sm font-semibold text-content-primary shadow-2">
              {name}
            </span>
          )}
        </button>
      </MapMarker>
    );
  };

  if (failed) {
    return (
      <p className="grid h-full place-items-center p-6 text-center text-base text-content-secondary">
        {t('map:map.failed')}
      </p>
    );
  }
  return (
    <>
      <div ref={containerRef} className="h-full w-full" />
      {map && (
        <>
          <MapMarker map={map} lat={center.lat} lng={center.lng} zIndex={5}>
            <span
              aria-hidden="true"
              className="pointer-events-none block h-5 w-5 rounded-full border-4 border-white bg-green-ink shadow-2"
            />
          </MapMarker>
          {groups.map((group) =>
            group.isCluster ? (
              <MapMarker
                // Position in the key: the same number of places can form another group
                key={`${group.lat},${group.lng}`}
                map={map}
                lat={group.lat}
                lng={group.lng}
                zIndex={12}
              >
                <button
                  type="button"
                  aria-label={t('map:map.cluster', { count: formatNumber(group.count, locale) })}
                  onClick={() => {
                    const bounds = new LngLatBounds();
                    group.items.forEach((item) => bounds.extend(item));
                    map.fitBounds(bounds, { padding: 72, maxZoom: 16 });
                  }}
                  className="grid h-12 w-12 place-items-center rounded-full border-2 border-white bg-green-300 text-base font-bold text-green-ink shadow-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
                >
                  {formatNumber(group.count, locale)}
                </button>
              </MapMarker>
            ) : (
              pin(group.items[0]!, false)
            )
          )}
          {selected && pin(selected, true)}
        </>
      )}
    </>
  );
}
