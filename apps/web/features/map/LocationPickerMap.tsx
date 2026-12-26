'use client';

import React, { useEffect, useRef } from 'react';
import type { MapMouseEvent } from 'maplibre-gl';
import { useLocale } from '@pranora/i18n';
import { MapPin } from '@pranora/ui';
import { MapMarker } from './MapMarker';
import { useMapLibre, type Coords } from './useMapLibre';

interface LocationPickerMapProps {
  value: Coords | null;
  center: Coords;
  onPick: (coords: Coords) => void;
}

export default function LocationPickerMap({ value, center, onPick }: LocationPickerMapProps) {
  const { t } = useLocale();
  const { containerRef, map, failed } = useMapLibre({
    center: value ?? center,
    zoom: value ? 15 : 11,
    insidePage: true,
  });
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!map) return;
    const handleClick = (event: MapMouseEvent) =>
      onPickRef.current({ lat: event.lngLat.lat, lng: event.lngLat.lng });
    // The arrow keys move the map; Enter then puts the pin in its middle
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const middle = map.getCenter();
      onPickRef.current({ lat: middle.lat, lng: middle.lng });
    };
    const canvas = map.getCanvas();
    map.on('click', handleClick);
    canvas.addEventListener('keydown', handleKey);
    return () => {
      map.off('click', handleClick);
      canvas.removeEventListener('keydown', handleKey);
    };
  }, [map]);

  // Follow a pin set from outside the map, and the district until there is a pin
  useEffect(() => {
    if (!map) return;
    if (!value) map.jumpTo({ center, zoom: 11 });
    else if (!map.getBounds().contains(value)) map.jumpTo({ center: value, zoom: 16 });
  }, [map, value, center]);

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
      {map && value && (
        <MapMarker map={map} lat={value.lat} lng={value.lng} anchor="bottom">
          <MapPin
            className="pointer-events-none h-11 w-11 fill-green-600 text-white"
            aria-hidden="true"
          />
        </MapMarker>
      )}
    </>
  );
}
