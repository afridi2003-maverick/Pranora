'use client';

import React from 'react';
import { deliveryArea, deliveryFee, getDistrictsByDivision, getDivisions } from '@pranora/api';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { Input, Select, Textarea, Truck } from '@pranora/ui';

export interface Delivery {
  name: string;
  phone: string;
  divisionId: number | null;
  districtId: number | null;
  home: string;
}

interface DeliveryDetailsProps {
  value: Delivery;
  onChange: (value: Delivery) => void;
  /** Left out for a signed-in customer, whose address is already verified. */
  email?: { value: string; onChange: (value: string) => void };
}

/** Who gets the order, and where. */
export function DeliveryDetails({ value, onChange, email }: DeliveryDetailsProps) {
  const { t, locale } = useLocale();
  const text = (key: string) => `${t(`services:shop.${key}`)} *`;
  const options = (items: Array<{ id: number; nameBn: string; nameEn: string }>, prompt: string) => [
    { value: '', label: t(`services:shop.${prompt}`) },
    ...items.map((item) => ({ value: String(item.id), label: locale === 'bn' ? item.nameBn : item.nameEn })),
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          autoComplete="name"
          label={text('guest.name')}
          maxLength={80}
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
        <Input
          type="tel"
          autoComplete="tel"
          label={text('phone')}
          placeholder="017XXXXXXXX"
          value={value.phone}
          onChange={(e) => onChange({ ...value, phone: e.target.value })}
        />
        <Select
          label={text('division')}
          options={options(getDivisions(), 'chooseDivision')}
          value={value.divisionId ?? ''}
          onChange={(e) => onChange({ ...value, divisionId: Number(e.target.value) || null, districtId: null })}
        />
        <Select
          label={text('district')}
          disabled={!value.divisionId}
          options={options(value.divisionId ? getDistrictsByDivision(value.divisionId) : [], 'chooseDistrict')}
          value={value.districtId ?? ''}
          onChange={(e) => onChange({ ...value, districtId: Number(e.target.value) || null })}
        />
      </div>
      {value.districtId && (
        <p role="status" className="flex items-center gap-2 text-base text-content-primary">
          <Truck className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          {t(`services:shop.areas.${deliveryArea(value.districtId)}`)} · {t('services:shop.delivery')}{' '}
          {formatCurrency(deliveryFee(value.districtId), locale)}
        </p>
      )}
      <Textarea
        label={text('address')}
        autoComplete="street-address"
        maxLength={400}
        rows={2}
        placeholder={t('services:shop.addressHint')}
        value={value.home}
        onChange={(e) => onChange({ ...value, home: e.target.value })}
      />
      {email && (
        <div className="space-y-1.5">
          <Input
            type="email"
            autoComplete="email"
            label={text('guest.email')}
            placeholder="name@example.com"
            value={email.value}
            onChange={(e) => email.onChange(e.target.value)}
          />
          <p className="text-base text-content-secondary">{t('services:shop.guest.emailWhy')}</p>
        </div>
      )}
    </div>
  );
}
