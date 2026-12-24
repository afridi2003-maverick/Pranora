'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { upsertRescuerProfile, type RescuerProfileRow } from '@pranora/api';
import { SpeciesSchema, UpsertRescuerProfileSchema, type Species } from '@pranora/validation';
import { useSession } from '../../hooks/useSession';
import { useToast } from '../../components/ToastProvider';
import { saveDemoRescuer } from '../../lib/demoWork';
import { DHAKA_CENTER, getCurrentCoords } from '../../lib/geolocation';
import { CheckField } from '../provider/CheckField';
import { SelectField } from '../provider/SelectField';

const RADIUS_KM = [3, 5, 10, 15, 25, 50];

type Problem = 'needPlace' | 'noPlace' | 'failed';

/** When, where and for which animals this rescuer can be offered cases. */
export function AvailabilityForm({ profile }: { profile: RescuerProfileRow | null }) {
  const { t, locale } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [available, setAvailable] = useState(profile?.is_available ?? false);
  const [radius, setRadius] = useState(Number(profile?.radius_km ?? 5));
  const [species, setSpecies] = useState<Species[]>(profile?.species ?? ['dog', 'cat']);
  // The exact base place is only ever sent, never shown.
  const [hasPlace, setHasPlace] = useState(Boolean(profile?.base_location));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  async function save(place?: { lat: number; lng: number }) {
    // Offers are matched by distance, so without a place this rescuer is never found.
    if (available && !place && !hasPlace) {
      setProblem('needPlace');
      return;
    }
    const input = UpsertRescuerProfileSchema.parse({
      user_id: isLive ? user!.id : '00000000-0000-4000-8000-000000000000',
      radius_km: radius,
      species,
      is_available: available,
      ...place,
    });
    if (isLive) {
      await upsertRescuerProfile(supabase, {
        userId: input.user_id,
        lat: input.lat,
        lng: input.lng,
        radiusKm: input.radius_km,
        species: input.species,
        isAvailable: input.is_available,
      });
    } else {
      saveDemoRescuer({
        radius_km: radius,
        species,
        is_available: available,
        ...(place && { base_location: 'saved' }),
      });
    }
    if (place) setHasPlace(true);
    showToast({
      type: 'success',
      message: t(`dash-work:rescuer.availability.${place ? 'placeSaved' : 'saved'}`),
    });
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  }

  const savePlace = () =>
    run(async () => {
      // A demo never asks where the visitor is
      const place = isLive ? await getCurrentCoords(15_000) : DHAKA_CENTER;
      if (place) await save(place);
      else setProblem('noPlace');
    });

  const radiusOptions = [...new Set([...RADIUS_KM, radius])].sort((a, b) => a - b);

  return (
    <Card className="p-4 border-stroke-subtle">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => save());
        }}
      >
        <CheckField
          label={t('dash-work:rescuer.availability.available')}
          checked={available}
          onChange={setAvailable}
        />
        <SelectField
          label={t('dash-work:rescuer.availability.radius')}
          value={String(radius)}
          onChange={(value) => setRadius(Number(value))}
          options={radiusOptions.map((km) => ({
            value: String(km),
            label: t('dash-work:rescuer.availability.km', {
              count: formatNumber(km, locale),
            }),
          }))}
        />
        <fieldset>
          <legend className="text-sm font-medium text-content-primary">
            {t('dash-work:rescuer.availability.species')}
          </legend>
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {SpeciesSchema.options.map((value) => (
              <CheckField
                key={value}
                label={t(`pets:species.${value}`)}
                checked={species.includes(value)}
                onChange={(checked) =>
                  setSpecies(checked ? [...species, value] : species.filter((s) => s !== value))
                }
              />
            ))}
          </div>
          {species.length === 0 && (
            <p className="text-base text-danger">
              {t('dash-work:rescuer.availability.needSpecies')}
            </p>
          )}
        </fieldset>
        <div className="space-y-2">
          <p className="text-base text-content-secondary">
            {t(`dash-work:rescuer.availability.${hasPlace ? 'placeSet' : 'placeMissing'}`)}
          </p>
          <Button
            type="button"
            variant="secondary"
            disabled={busy || species.length === 0}
            onClick={savePlace}
          >
            {t('dash-work:rescuer.availability.useMyPlace')}
          </Button>
        </div>
        {problem && (
          <p role="alert" className="text-base text-danger">
            {t(`dash-work:rescuer.${problem === 'failed' ? 'failed' : `availability.${problem}`}`)}
          </p>
        )}
        <Button type="submit" disabled={busy || species.length === 0}>
          {t(`dash-work:rescuer.${busy ? 'saving' : 'save'}`)}
        </Button>
      </form>
    </Card>
  );
}
