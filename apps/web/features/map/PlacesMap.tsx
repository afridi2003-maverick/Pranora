'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LngLatBounds, type GeoJSONSource, type MapLibreEvent } from 'maplibre-gl';
import { formatNumber, useLocale } from '@pranora/i18n';
import { clusterMarkers, type NearbyClinicResult, type NearbyResponder } from '@pranora/api';
import { HeartHandshake } from '@pranora/ui';
import { localName } from './localName';
import { MapMarker } from './MapMarker';
import { LAYER_ICONS, layerOf } from './placeKinds';
import { useMapLibre, type Coords } from './useMapLibre';

const RADIUS = 'search-radius';

interface PlacesMapProps {
  center: Coords;
  /** The person's own position, when they shared it. */
  you: Coords | null;
  radiusKm: number;
  places: NearbyClinicResult[];
  responders: NearbyResponder[];
  selectedId: string | null;
  hoveredId: string | null;
  /** A new object moves the map to this place. */
  focus: { place: Coords } | null;
  /** True when the person chose this view, so new results must not move it. */
  keepView: boolean;
  onSelect: (locationId: string) => void;
  onSelectResponder: (rescuerId: string) => void;
  /** The person moved the map by hand. */
  onMoved: (center: Coords) => void;
}

/** A ring of points around the search centre. */
function circle(center: Coords, radiusKm: number) {
  const dLng = radiusKm / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  const dLat = radiusKm / 110.574;
  const ring = Array.from({ length: 65 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI;
    return [center.lng + dLng * Math.cos(angle), center.lat + dLat * Math.sin(angle)];
  });
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] },
  };
}

export default function PlacesMap({
  center,
  you,
  radiusKm,
  places,
  responders,
  selectedId,
  hoveredId,
  focus,
  keepView,
  onSelect,
  onSelectResponder,
  onMoved,
}: PlacesMapProps) {
  const { t, locale } = useLocale();
  const { containerRef, map, failed } = useMapLibre({ center, zoom: 12 });
  const [zoom, setZoom] = useState(12);
  const onMovedRef = useRef(onMoved);
  onMovedRef.current = onMoved;

  useEffect(() => {
    if (!map) return;
    const handleMoveEnd = (event: MapLibreEvent) => {
      setZoom(map.getZoom());
      if (event.originalEvent) onMovedRef.current(map.getCenter());
    };
    map.on('moveend', handleMoveEnd);
    return () => {
      map.off('moveend', handleMoveEnd);
    };
  }, [map]);

  // The searched area
  useEffect(() => {
    if (!map) return;
    const draw = () => {
      const source = map.getSource(RADIUS) as GeoJSONSource | undefined;
      if (source) {
        source.setData(circle(center, radiusKm));
        return;
      }
      map.addSource(RADIUS, { type: 'geojson', data: circle(center, radiusKm) });
      const green = getComputedStyle(document.documentElement)
        .getPropertyValue('--color-green-600')
        .trim();
      map.addLayer({
        id: RADIUS,
        type: 'line',
        source: RADIUS,
        paint: { 'line-color': green, 'line-width': 2, 'line-dasharray': [3, 2] },
      });
    };
    if (map.getSource(RADIUS) || map.isStyleLoaded()) {
      draw();
      return;
    }
    map.once('style.load', draw);
    return () => {
      map.off('style.load', draw);
    };
  }, [map, center, radiusKm]);

  // Show the search centre and everything found
  useEffect(() => {
    if (!map || keepView) return;
    const bounds = new LngLatBounds(center, center);
    places.forEach((place) => bounds.extend(place));
    map.fitBounds(bounds, { padding: 56, maxZoom: 14, animate: false });
  }, [map, center, places, keepView]);

  useEffect(() => {
    if (map && focus) map.easeTo({ center: focus.place, zoom: Math.max(map.getZoom(), 14) });
  }, [map, focus]);

  const chosenIds = [selectedId, hoveredId];
  // clusterMarkers counts in 256 px tiles, the map in 512 px ones
  const groups = useMemo(
    () =>
      clusterMarkers(
        places.filter((p) => p.locationId !== selectedId && p.locationId !== hoveredId),
        zoom + 1,
        44
      ),
    [places, selectedId, hoveredId, zoom]
  );
  const chosen = places.filter((p) => chosenIds.includes(p.locationId));

  const pin = (place: NearbyClinicResult, isChosen: boolean) => {
    const Icon = LAYER_ICONS[layerOf(place)];
    const urgent = place.hasEmergency || place.is24h;
    const name = localName(place, locale);
    return (
      <MapMarker
        key={place.locationId}
        map={map!}
        lat={place.lat}
        lng={place.lng}
        zIndex={isChosen ? 30 : urgent ? 11 : 10}
      >
        <button
          type="button"
          aria-label={urgent ? t('map:map.urgentPlace', { name }) : name}
          aria-pressed={place.locationId === selectedId}
          onClick={() => onSelect(place.locationId)}
          className="relative grid h-12 w-12 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
        >
          <span
            className={`grid place-items-center rounded-full border-2 border-white text-white shadow-2 ${
              isChosen ? 'h-11 w-11 ring-2 ring-green-ink' : 'h-9 w-9'
            } ${urgent ? 'bg-emergency-600' : isChosen ? 'bg-green-800' : 'bg-green-600'}`}
          >
            <Icon className={isChosen ? 'h-6 w-6' : 'h-5 w-5'} aria-hidden="true" />
          </span>
          {isChosen && (
            <span className="pointer-events-none absolute top-full max-w-[200px] truncate rounded-pill bg-app-card px-3 py-1 text-sm font-semibold text-content-primary shadow-2">
              {name}
            </span>
          )}
        </button>
      </MapMarker>
    );
  };

  return (
    <div className="absolute inset-0 bg-app-elevated">
      <div ref={containerRef} className="h-full w-full" />
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-base text-content-secondary">
          {t('map:map.failed')}
        </p>
      )}
      {map && (
        <>
          {you && (
            <MapMarker map={map} lat={you.lat} lng={you.lng} zIndex={5}>
              <span
                role="img"
                aria-label={t('map:map.you')}
                className="block h-5 w-5 rounded-full border-4 border-white bg-green-ink shadow-2"
              />
            </MapMarker>
          )}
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
          {chosen.map((place) => pin(place, true))}
          {responders.map((responder) => (
            <MapMarker
              key={responder.rescuer_id}
              map={map}
              lat={responder.lat}
              lng={responder.lng}
              zIndex={8}
            >
              <button
                type="button"
                aria-label={responder.display_name ?? t('map:responders.layer')}
                onClick={() => onSelectResponder(responder.rescuer_id)}
                className="grid h-12 w-12 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
              >
                <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-stroke-active bg-app-card text-accent shadow-2">
                  <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                </span>
              </button>
            </MapMarker>
          ))}
        </>
      )}
    </div>
  );
}
