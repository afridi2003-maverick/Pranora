import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  listFinishedRescueCases,
  type Page as ListPage,
  type RescueCaseWithReport,
} from '@pranora/api';
import { formatDate, useLocale } from '@pranora/i18n';
import { EmptyCard, IconTile, RecordCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { Btn, StatusTag, Txt } from '../payments/kit';

/** The cases this rescuer has finished, newest first. */
export function FinishedCases() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [{ items, hasMore }, state] = useLiveData<ListPage<RescueCaseWithReport>>(
    (client) => listFinishedRescueCases(client, user!.id, { page }),
    {
      empty: { items: [], hasMore: false },
      sample: { items: [], hasMore: false },
      deps: [page],
    }
  );
  useStepBack(state.status, items.length, page, setPage);

  return (
    <LoadGate state={state}>
      {items.length === 0 && <EmptyCard title={t('dash-work:rescuer.history.empty')} />}
      {items.map(({ rescueCase, report }) => (
        <RecordCard
          key={rescueCase.id}
          lead={<IconTile name="paw" />}
          title={
            report
              ? `${t(`pets:species.${report.species}`)} · ${t(`rescue:report.types.${report.kind}`)}`
              : `#${rescueCase.id.slice(0, 8)}`
          }
          chip={
            <StatusTag
              status="completed"
              label={t(
                rescueCase.outcome
                  ? `dash-work:rescuer.outcome.${rescueCase.outcome}`
                  : `rescue:caseStatus.${rescueCase.status}`
              )}
            />
          }
          actions={
            <Btn
              kind="secondary"
              label={t('dash-work:rescuer.active.open')}
              onPress={() => router.push(`/rescue/cases/${rescueCase.id}` as never)}
            />
          }
        >
          <Txt tone="textSecondary">
            {[report?.area_text, formatDate(rescueCase.updated_at, locale)]
              .filter(Boolean)
              .join(' · ')}
          </Txt>
        </RecordCard>
      ))}
      <Pager page={page} hasMore={hasMore} onChange={setPage} />
    </LoadGate>
  );
}
