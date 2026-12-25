'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { DISTRICTS, getUpazilasByDistrict } from '@pranora/api';
import { Button, LocateFixed, Modal, Select } from '@pranora/ui';
import { DHAKA_DISTRICT_ID, districtOptions } from '../../lib/districts';
import { localName } from './localName';
import type { Coords } from './useMapLibre';

interface AreaPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onPick: (coords: Coords, name: string) => void;
  onUseMyLocation: () => void;
}

/** For people who cannot or do not want to share their position. */
export function AreaPicker({ isOpen, onClose, onPick, onUseMyLocation }: AreaPickerProps) {
  const { t, locale, isBangla } = useLocale();
  const [districtId, setDistrictId] = useState(DHAKA_DISTRICT_ID);
  const [upazilaId, setUpazilaId] = useState(0);
  const upazilas = getUpazilasByDistrict(districtId);

  const confirm = () => {
    const area =
      upazilas.find((u) => u.id === upazilaId) ?? DISTRICTS.find((d) => d.id === districtId)!;
    onPick({ lat: area.lat, lng: area.lng }, localName(area, locale));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('map:picker.title')}
      variant="bottomSheet"
      footer={<Button onClick={confirm}>{t('map:picker.confirm')}</Button>}
    >
      <div className="space-y-4">
        <Button
          variant="secondary"
          isFullWidth
          leftIcon={<LocateFixed className="h-5 w-5" aria-hidden="true" />}
          onClick={onUseMyLocation}
        >
          {t('map:useMyLocation')}
        </Button>
        <Select
          label={t('map:picker.district')}
          value={String(districtId)}
          onChange={(e) => {
            setDistrictId(Number(e.target.value));
            setUpazilaId(0);
          }}
          options={districtOptions(isBangla).map((d) => ({ value: String(d.id), label: d.name }))}
        />
        {upazilas.length > 0 && (
          <Select
            label={t('map:picker.upazila')}
            value={String(upazilaId)}
            onChange={(e) => setUpazilaId(Number(e.target.value))}
            options={[
              { value: '0', label: t('map:picker.wholeDistrict') },
              ...upazilas.map((u) => ({
                value: String(u.id),
                label: localName(u, locale),
              })),
            ]}
          />
        )}
      </div>
    </Modal>
  );
}
