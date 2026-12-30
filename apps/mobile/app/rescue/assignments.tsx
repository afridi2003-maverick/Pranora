import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Choices } from '../../features/payments/kit';
import {
  ActiveCases,
  DeclinedCases,
  FinishedCases,
  OfferList,
  RescuerPage,
} from '../../features/rescue';

const TABS = ['new', 'active', 'past', 'declined'] as const;

/** Every case of a rescuer: waiting for an answer, being worked on, finished, or turned down. */
export default function RescuerAssignmentsScreen() {
  const { t } = useLocale();
  const [tab, setTab] = useState<(typeof TABS)[number]>('new');
  return (
    <RescuerPage
      title={t('dash-work:rescuer.casesPage.title')}
      text={t('dash-work:rescuer.casesPage.text')}
    >
      {(context) => (
        <>
          <Choices
            value={tab}
            onChange={setTab}
            options={TABS.map((id) => ({
              id,
              label: t(`dash-work:rescuer.${id === 'declined' ? 'totals' : 'casesPage'}.${id}`),
            }))}
          />
          {tab === 'new' && <OfferList {...context} />}
          {tab === 'active' && <ActiveCases version={context.version} />}
          {tab === 'past' && <FinishedCases />}
          {tab === 'declined' && <DeclinedCases />}
        </>
      )}
    </RescuerPage>
  );
}
