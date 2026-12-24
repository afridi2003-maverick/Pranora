'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { FilterTabs } from '../../components/dashboard';
import { ActiveCases } from './ActiveCases';
import { CaseHistory } from './CaseHistory';
import { OfferList } from './OfferList';
import { RescuerPage } from './RescuerPage';

const TABS = ['new', 'active', 'past'] as const;

export function RescuerCases() {
  const { t } = useLocale();
  const [tab, setTab] = useState<(typeof TABS)[number]>('new');
  return (
    <RescuerPage
      title={t('dash-work:rescuer.casesPage.title')}
      text={t('dash-work:rescuer.casesPage.text')}
    >
      {({ version, onChanged }) => (
        <>
          <FilterTabs
            label={t('dash-work:rescuer.casesPage.filter')}
            value={tab}
            onChange={setTab}
            options={TABS.map((value) => ({
              value,
              label: t(`dash-work:rescuer.casesPage.${value}`),
            }))}
          />
          {tab === 'new' && <OfferList version={version} onChanged={onChanged} />}
          {tab === 'active' && <ActiveCases version={version} />}
          {tab === 'past' && <CaseHistory />}
        </>
      )}
    </RescuerPage>
  );
}
