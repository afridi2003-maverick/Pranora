'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Marker, type Map as MapLibreMap, type PositionAnchor } from 'maplibre-gl';

interface MapMarkerProps {
  map: MapLibreMap;
  lat: number;
  lng: number;
  anchor?: PositionAnchor;
  zIndex?: number;
  children: React.ReactNode;
}

/** Puts React content on the map at one place. */
export function MapMarker({ map, lat, lng, anchor = 'center', zIndex = 1, children }: MapMarkerProps) {
  const [element] = useState(() => document.createElement('div'));

  useEffect(() => {
    const marker = new Marker({ element, anchor }).setLngLat([lng, lat]).addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, element, anchor, lat, lng]);

  useEffect(() => {
    element.style.zIndex = String(zIndex);
  }, [element, zIndex]);

  return createPortal(children, element);
}
