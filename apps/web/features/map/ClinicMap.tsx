'use client';

/**
 * ClinicMap — real interactive map (MapLibre GL) for the Nearby Vet map (MAP P0).
 *
 * Replaces the previous simulated CSS canvas with real tiles. It renders the
 * user location, a search-radius circle and a marker per nearby clinic, and
 * reports marker taps back to the page so the existing list/selection logic
 * keeps working unchanged.
 *
 * Tiles: set NEXT_PUBLIC_MAPTILER_KEY for a MapTiler streets style; otherwise
 * it falls back to a keyless OpenStreetMap raster style (fine for dev/demo —
 * production should configure a proper tile provider).
 */

import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Ambulance, Hospital, Landmark, ShoppingBag, Siren } from '@pranora/ui';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { NearbyClinicResult, NearbyResponder } from '@pranora/api';

export interface ClinicMapProps {
  userCoords: { lat: number; lng: number };
  clinics: NearbyClinicResult[];
  selectedClinicId: string | null;
  onSelectClinic: (locationId: string) => void;
  radiusKm: number;
  isBangla: boolean;
  /** Opt-in rescue responders (MAP P3). Positions are grid-snapped (~1 km). */
  responders?: NearbyResponder[];
  selectedResponderId?: string | null;
  onSelectResponder?: (rescuerId: string) => void;
}

const RADIUS_SOURCE_ID = 'search-radius';
const RADIUS_FILL_LAYER = 'search-radius-fill';
const RADIUS_LINE_LAYER = 'search-radius-line';

/** MapTiler streets if a key is set, else a keyless OSM raster style. */
function resolveMapStyle(): string | maplibregl.StyleSpecification {
  const key = process.env.NEXT_PUBLIC_MAPTILER_KEY;
  if (key) {
    return `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`;
  }
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
  };
}

/** Geodesic circle polygon (approx) for the search-radius overlay. */
function circleFeature(center: { lat: number; lng: number }, radiusKm: number, points = 72) {
  const coords: [number, number][] = [];
  const dx = radiusKm / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  const dy = radiusKm / 110.574;
  for (let i = 0; i <= points; i++) {
    const theta = (i / points) * 2 * Math.PI;
    coords.push([center.lng + dx * Math.cos(theta), center.lat + dy * Math.sin(theta)]);
  }
  return {
    type: 'Feature' as const,
    geometry: { type: 'Polygon' as const, coordinates: [coords] },
    properties: {},
  };
}

/** Builds the DOM element for one clinic marker. */
function clinicMarkerEl(clinic: NearbyClinicResult, selected: boolean): HTMLElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'pranora-clinic-marker';
  el.setAttribute('aria-label', clinic.nameEn ?? 'clinic');
  const isShop = clinic.type === 'pet_shop';
  const bg = isShop
    ? '#7c3aed'
    : clinic.hasEmergency
      ? '#e23b3b'
      : clinic.isGovernment
        ? '#2f7b53'
        : '#2563a8';
  const Glyph = isShop
    ? ShoppingBag
    : clinic.hasEmergency
      ? Siren
      : clinic.isGovernment
        ? Landmark
        : Hospital;
  el.style.cssText = [
    'cursor:pointer',
    'width:' + (selected ? '38px' : '30px'),
    'height:' + (selected ? '38px' : '30px'),
    'border-radius:50%',
    'border:2px solid #ffffff',
    'background:' + bg,
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'font-size:' + (selected ? '17px' : '14px'),
    'box-shadow:0 2px 6px rgba(0,0,0,.35)',
    'transition:all .15s ease',
    selected ? 'z-index:10;outline:3px solid rgba(37,99,235,.45)' : 'z-index:1',
  ].join(';');
  createRoot(el).render(<Glyph width="1.1em" height="1.1em" color="#ffffff" aria-hidden="true" />);
  return el;
}

/** Builds the DOM element for one responder marker (MAP P3). Teal, distinct
 * from clinic pins; marks an approximate (~1 km) area, not an exact home. */
function responderMarkerEl(selected: boolean): HTMLElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'pranora-responder-marker';
  el.setAttribute('aria-label', 'rescue responder');
  el.style.cssText = [
    'cursor:pointer',
    'width:' + (selected ? '36px' : '28px'),
    'height:' + (selected ? '36px' : '28px'),
    'border-radius:50% 50% 50% 0',
    'transform:rotate(-45deg)',
    'border:2px solid #ffffff',
    'background:#0d9488',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'box-shadow:0 2px 6px rgba(0,0,0,.35)',
    'transition:all .15s ease',
    selected ? 'z-index:11;outline:3px solid rgba(13,148,136,.45)' : 'z-index:2',
  ].join(';');
  const glyph = document.createElement('span');
  createRoot(glyph).render(
    <Ambulance width="1.1em" height="1.1em" color="#ffffff" aria-hidden="true" />
  );
  glyph.style.cssText = 'transform:rotate(45deg);font-size:' + (selected ? '16px' : '13px');
  el.appendChild(glyph);
  return el;
}

/** Builds the DOM element for the "you are here" marker. */
function userMarkerEl(): HTMLElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'width:18px',
    'height:18px',
    'border-radius:50%',
    'background:#2563eb',
    'border:3px solid #ffffff',
    'box-shadow:0 0 0 6px rgba(37,99,235,.20)',
  ].join(';');
  return el;
}

export function ClinicMap({
  userCoords,
  clinics,
  selectedClinicId,
  onSelectClinic,
  radiusKm,
  isBangla,
  responders,
  selectedResponderId,
  onSelectResponder,
}: ClinicMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loadedRef = useRef(false);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const clinicMarkersRef = useRef<Record<string, maplibregl.Marker>>({});
  const responderMarkersRef = useRef<Record<string, maplibregl.Marker>>({});

  // Keep the latest select handlers without re-initialising the map.
  const onSelectRef = useRef(onSelectClinic);
  onSelectRef.current = onSelectClinic;
  const onSelectResponderRef = useRef(onSelectResponder);
  onSelectResponderRef.current = onSelectResponder;

  // Initialise the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: resolveMapStyle(),
      center: [userCoords.lng, userCoords.lat],
      zoom: 12,
      attributionControl: { compact: true },
    });
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

    map.on('load', () => {
      loadedRef.current = true;
      map.addSource(RADIUS_SOURCE_ID, {
        type: 'geojson',
        data: circleFeature(userCoords, radiusKm),
      });
      map.addLayer({
        id: RADIUS_FILL_LAYER,
        type: 'fill',
        source: RADIUS_SOURCE_ID,
        paint: { 'fill-color': '#2f7b53', 'fill-opacity': 0.08 },
      });
      map.addLayer({
        id: RADIUS_LINE_LAYER,
        type: 'line',
        source: RADIUS_SOURCE_ID,
        paint: { 'line-color': '#2f7b53', 'line-width': 1.5, 'line-opacity': 0.5 },
      });

      userMarkerRef.current = new maplibregl.Marker({ element: userMarkerEl() })
        .setLngLat([userCoords.lng, userCoords.lat])
        .addTo(map);
    });

    return () => {
      loadedRef.current = false;
      Object.values(clinicMarkersRef.current).forEach((m) => m.remove());
      clinicMarkersRef.current = {};
      Object.values(responderMarkersRef.current).forEach((m) => m.remove());
      responderMarkersRef.current = {};
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recenter + move user marker + radius circle when the location or radius changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    map.flyTo({ center: [userCoords.lng, userCoords.lat], essential: true });
    userMarkerRef.current?.setLngLat([userCoords.lng, userCoords.lat]);
    const src = map.getSource(RADIUS_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    src?.setData(circleFeature(userCoords, radiusKm) as never);
  }, [userCoords, radiusKm]);

  // Rebuild clinic markers when the result set or selection changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    Object.values(clinicMarkersRef.current).forEach((m) => m.remove());
    clinicMarkersRef.current = {};

    clinics.forEach((clinic) => {
      if (typeof clinic.lat !== 'number' || typeof clinic.lng !== 'number') return;
      const selected = clinic.locationId === selectedClinicId;
      const el = clinicMarkerEl(clinic, selected);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current(clinic.locationId);
      });
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([clinic.lng, clinic.lat])
        .addTo(map);
      clinicMarkersRef.current[clinic.locationId] = marker;
    });
  }, [clinics, selectedClinicId, isBangla]);

  // Rebuild responder markers when the responder set or selection changes (MAP P3).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    Object.values(responderMarkersRef.current).forEach((m) => m.remove());
    responderMarkersRef.current = {};

    (responders ?? []).forEach((responder) => {
      if (typeof responder.lat !== 'number' || typeof responder.lng !== 'number') return;
      const selected = responder.rescuer_id === selectedResponderId;
      const el = responderMarkerEl(selected);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectResponderRef.current?.(responder.rescuer_id);
      });
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([responder.lng, responder.lat])
        .addTo(map);
      responderMarkersRef.current[responder.rescuer_id] = marker;
    });
  }, [responders, selectedResponderId]);

  // Pan to the selected clinic.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current || !selectedClinicId) return;
    const clinic = clinics.find((c) => c.locationId === selectedClinicId);
    if (clinic && typeof clinic.lat === 'number' && typeof clinic.lng === 'number') {
      map.easeTo({ center: [clinic.lng, clinic.lat], duration: 400 });
    }
  }, [selectedClinicId, clinics]);

  return <div ref={containerRef} className="absolute inset-0 h-full w-full" />;
}

export default ClinicMap;
