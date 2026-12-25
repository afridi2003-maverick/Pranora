'use client';

import React, { useId, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLocale } from '@pranora/i18n';
import { Button, CheckCircle2, LocateFixed } from '@pranora/ui';
import { getCurrentCoords } from '../../lib/geolocation';
import type { Coords } from './useMapLibre';

// MapLibre needs a browser, and most of the form does not need MapLibre
const LocationPickerMap = dynamic(() => import('./LocationPickerMap'), { ssr: false });

interface LocationPickerProps {
  label: string;
  value: Coords | null;
  /** Where the map opens while there is no pin. */
  center: Coords;
  onChange: (coords: Coords) => void;
  error?: string;
}

const isInBangladesh = ({ lat, lng }: Coords) => lat > 20.3 && lat < 26.8 && lng > 87.9 && lng < 92.8;

/** Asks for one exact place, by GPS or by tapping the map. It never fills in a place by itself. */
export function LocationPicker({ label, value, center, onChange, error }: LocationPickerProps) {
  const { t } = useLocale();
  const id = useId();
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const pick = (coords: Coords) => {
    if (!isInBangladesh(coords)) {
      setProblem(t('map:pin.outside'));
      return;
    }
    setProblem(null);
    onChange(coords);
  };

  const useMyLocation = async () => {
    setLocating(true);
    const coords = await getCurrentCoords(10_000);
    setLocating(false);
    if (coords) pick(coords);
    else setProblem(t('map:pin.noGps'));
  };

  const message = problem ?? (value ? null : error);
  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-help`}
      data-invalid={Boolean(error && !value)}
      tabIndex={-1}
      className="space-y-3 focus:outline-none"
    >
      <div>
        <p id={`${id}-label`} className="text-base font-semibold text-content-primary">
          {label}
        </p>
        <p id={`${id}-help`} className="text-base text-content-secondary">
          {t('map:pin.help')}
        </p>
      </div>
      <Button
        type="button"
        variant="secondary"
        isLoading={locating}
        leftIcon={<LocateFixed className="h-5 w-5" aria-hidden="true" />}
        onClick={useMyLocation}
      >
        {t('map:useMyLocation')}
      </Button>
      <div
        className={`relative isolate h-72 overflow-hidden rounded-card border bg-app-elevated ${
          message ? 'border-danger-line' : 'border-stroke-medium'
        }`}
      >
        <LocationPickerMap value={value} center={center} onPick={pick} />
      </div>
      <div role="status">
        {message ? (
          <p className="text-base font-medium text-danger">{message}</p>
        ) : (
          value && (
            <p className="flex items-center gap-2 text-base font-medium text-accent">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              {t('map:pin.set')}
            </p>
          )
        )}
      </div>
    </div>
  );
}
