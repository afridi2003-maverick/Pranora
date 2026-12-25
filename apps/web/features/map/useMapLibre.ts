import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useLocale } from '@pranora/i18n';

// The library cannot find its own worker file after bundling
maplibregl.setWorkerUrl(
  new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString()
);

export interface Coords {
  lat: number;
  lng: number;
}

/** MapTiler streets when a key is set, else plain OpenStreetMap pictures. */
function mapStyle(): string | maplibregl.StyleSpecification {
  const key = process.env.NEXT_PUBLIC_MAPTILER_KEY;
  if (key) return `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`;
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
      },
    },
    layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
  };
}

/** Starts one map inside `containerRef`. `map` is null until it can take markers. */
export function useMapLibre(options: { center: Coords; zoom: number; insidePage?: boolean }) {
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    let created: maplibregl.Map;
    try {
      created = new maplibregl.Map({
        container: containerRef.current,
        style: mapStyle(),
        center: options.center,
        zoom: options.zoom,
        minZoom: 5,
        maxZoom: 18,
        dragRotate: false,
        pitchWithRotate: false,
        // On a long page one finger must still scroll the page
        cooperativeGestures: options.insidePage ?? false,
        attributionControl: { compact: true },
        locale: {
          'Map.Title': t('map:map.title'),
          'NavigationControl.ZoomIn': t('map:map.zoomIn'),
          'NavigationControl.ZoomOut': t('map:map.zoomOut'),
          'CooperativeGesturesHandler.WindowsHelpText': t('map:map.ctrlScroll'),
          'CooperativeGesturesHandler.MacHelpText': t('map:map.cmdScroll'),
          'CooperativeGesturesHandler.MobileHelpText': t('map:map.twoFingers'),
        },
      });
    } catch {
      // No WebGL on this device: the list and the buttons around the map still work
      setFailed(true);
      return;
    }
    created.touchZoomRotate.disableRotation();
    created.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    setMap(created);
    return () => {
      setMap(null);
      created.remove();
    };
    // The map starts once; later changes go through `map`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { containerRef, map, failed };
}
