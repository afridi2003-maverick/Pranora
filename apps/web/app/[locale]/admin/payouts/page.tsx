'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import type { PayoutKind } from '@pranora/api';
import { FilterTabs, PageHeading } from '@/components/dashboard';
import { CompletedPayouts, DuePayouts } from '@/features/admin-payouts';
import { SelectField } from '@/features/provider/SelectField';

export default function AdminPayoutsPage() {
  const { t, isBangla } = useLocale();
  const [filter, setFilter] = useState<'due' | 'completed'>('due');
  const [kind, setKind] = useState<PayoutKind>('all');

  return (
    <>
      <PageHeading title={t('dash-admin:nav.payouts')} />
      <div className="max-w-xs">
        <SelectField
          label={t('dash-admin:payouts.kind')}
          value={kind}
          onChange={setKind}
          options={(['all', 'clinic', 'shop'] as const).map((value) => ({
            value,
            label: t(`dash-admin:payouts.kinds.${value}`),
          }))}
        />
      </div>
      <FilterTabs
        label={isBangla ? 'অবস্থা' : 'Status'}
        value={filter}
        onChange={setFilter}
        options={(['due', 'completed'] as const).map((value) => ({
          value,
          label: t(`dash-admin:payouts.${value}`),
        }))}
      />
      {/* A new list starts on its first page */}
      {filter === 'due' ? (
        <DuePayouts key={kind} kind={kind} />
      ) : (
        <CompletedPayouts key={kind} kind={kind} />
      )}
    </>
  );
}
