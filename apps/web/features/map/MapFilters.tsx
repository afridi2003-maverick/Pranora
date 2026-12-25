'use client';

import React from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { NO_PLACE_FILTERS, RADIUS_TIERS_KM, type MapLayer, type PlaceFilters } from '@pranora/api';
import { Button, Chip, Modal, Switch } from '@pranora/ui';

interface MapFiltersProps {
  isOpen: boolean;
  onClose: () => void;
  layer: MapLayer;
  filters: PlaceFilters;
  onChange: (filters: PlaceFilters) => void;
  showResponders: boolean;
  onShowResponders: (show: boolean) => void;
}

const SPECIES = ['dog', 'cat', 'bird', 'rabbit'] as const;
const FEES = [300, 500, 1000];

export function MapFilters({
  isOpen,
  onClose,
  layer,
  filters,
  onChange,
  showResponders,
  onShowResponders,
}: MapFiltersProps) {
  const { t, locale } = useLocale();
  const set = (change: Partial<PlaceFilters>) => onChange({ ...filters, ...change });

  function choice<T>(
    title: string,
    value: T | null,
    options: Array<{ value: T | null; label: string }>,
    onPick: (value: T | null) => void
  ) {
    return (
      <fieldset>
        <legend className="mb-2 text-base font-semibold text-content-primary">{title}</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((option) => (
            <span key={option.label} className="contents">
              <Chip
                label={option.label}
                isSelected={option.value === value}
                onSelect={() => onPick(option.value)}
              />
            </span>
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('map:filters.title')}
      variant="bottomSheet"
      footer={
        <>
          <Button variant="ghost" onClick={() => onChange(NO_PLACE_FILTERS)}>
            {t('map:filters.clear')}
          </Button>
          <Button onClick={onClose}>{t('map:filters.done')}</Button>
        </>
      }
    >
      <div className="space-y-5">
        {choice(
          t('map:filters.distance'),
          filters.radiusKm,
          [
            { value: null, label: t('map:filters.auto') },
            ...RADIUS_TIERS_KM.map((km) => ({
              value: km as number,
              label: t('map:filters.km', { km: formatNumber(km, locale) }),
            })),
          ],
          (radiusKm) => set({ radiusKm })
        )}
        <div className="flex flex-col">
          <Switch
            checked={filters.openNow}
            onChange={(openNow) => set({ openNow })}
            label={t('map:filters.openNow')}
          />
          {layer === 'vet' && (
            <>
              <Switch
                checked={filters.open24h}
                onChange={(open24h) => set({ open24h })}
                label={t('map:clinic.open247')}
              />
              <Switch
                checked={filters.homeVisit}
                onChange={(homeVisit) => set({ homeVisit })}
                label={t('map:clinic.homeVisit')}
              />
            </>
          )}
          <Switch
            checked={showResponders}
            onChange={onShowResponders}
            label={t('map:responders.show')}
            description={t('map:responders.approxNote')}
          />
        </div>
        {layer === 'vet' && (
          <>
            {choice(
              t('map:filters.ownership'),
              filters.ownership,
              (['all', 'govt', 'private'] as const).map((value) => ({
                value,
                label: t(`map:filters.${value}`),
              })),
              (ownership) => set({ ownership: ownership ?? 'all' })
            )}
            {choice(
              t('map:filters.species'),
              filters.species as string | null,
              [
                { value: null, label: t('map:filters.all') },
                ...SPECIES.map((value) => ({
                  value: value as string,
                  label: t(`pets:species.${value}`),
                })),
              ],
              (species) => set({ species: species as PlaceFilters['species'] })
            )}
            {choice(
              t('map:filters.fee'),
              filters.maxFee,
              [
                { value: null, label: t('map:filters.anyFee') },
                ...FEES.map((fee) => ({
                  value: fee,
                  label: t('map:filters.upTo', { fee: formatCurrency(fee, locale) }),
                })),
              ],
              (maxFee) => set({ maxFee })
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
