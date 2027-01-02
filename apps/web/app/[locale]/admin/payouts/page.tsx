'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import type { PayoutKind } from '@pranora/api';
import { DropdownField } from '@/components/DropdownField';
import { FilterTabs, PageHeading } from '@/components/dashboard';
import { CompletedPayouts, DuePayouts, WithdrawRequests } from '@/features/admin-payouts';

const LISTS = { due: DuePayouts, completed: CompletedPayouts, requests: WithdrawRequests };
type ListName = keyof typeof LISTS;

export default function AdminPayoutsPage() {
  const { t } = useLocale();
  const [name, setName] = useState<ListName>('due');
  const [kind, setKind] = useState<PayoutKind>('all');
  const List = LISTS[name];

  return (
    <>
      <PageHeading title={t('dash-admin:nav.payouts')} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FilterTabs
          label={t('dash-admin:payouts.lists')}
          value={name}
          onChange={setName}
          options={(Object.keys(LISTS) as ListName[]).map((value) => ({
            value,
            label: t(`dash-admin:payouts.${value}`),
          }))}
        />
        <div className="w-full sm:w-64">
          <DropdownField
            label={t('dash-admin:payouts.kind')}
            value={kind}
            onChange={setKind}
            options={(['all', 'clinic', 'shop'] as const).map((value) => ({
              value,
              label: t(`dash-admin:payouts.kinds.${value}`),
            }))}
          />
        </div>
      </div>
      {/* A new list starts on its first page */}
      <List key={`${name}-${kind}`} kind={kind} />
    </>
  );
}
