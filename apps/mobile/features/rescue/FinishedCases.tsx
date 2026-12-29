import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  getRescuerTotals,
  listFinishedRescueCases,
  type Page as ListPage,
  type RescueCaseWithReport,
  type RescuerTotals as Totals,
} from '@pranora/api';
import { formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { Btn, Card, Row, StatusTag, Txt } from '../payments/kit';

/** How many cases the rescuer works on, finished and declined. */
export function RescuerTotals() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [totals, state] = useLiveData<Totals | null>(
    (client) => getRescuerTotals(client, user!.id),
    { empty: null, sample: null }
  );
  return (
    <LoadGate state={state}>
      {totals && (
        <Card>
          {(['active', 'finished', 'declined'] as const).map((key) => (
            <Row
              key={key}
              label={t(`dash-work:rescuer.totals.${key}`)}
              value={formatNumber(totals[key], locale)}
            />
          ))}
        </Card>
      )}
    </LoadGate>
  );
}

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
      {items.length === 0 && <Txt tone="textSecondary">{t('dash-work:rescuer.history.empty')}</Txt>}
      {items.map(({ rescueCase, report }) => (
        <Card key={rescueCase.id}>
          <Txt size={16} bold>
            {report
              ? `${t(`pets:species.${report.species}`)} · ${t(`rescue:report.types.${report.kind}`)}`
              : `#${rescueCase.id.slice(0, 8)}`}
          </Txt>
          <View style={{ flexDirection: 'row' }}>
            <StatusTag
              status="completed"
              label={t(
                rescueCase.outcome
                  ? `dash-work:rescuer.outcome.${rescueCase.outcome}`
                  : `rescue:caseStatus.${rescueCase.status}`
              )}
            />
          </View>
          <Txt size={13} tone="textSecondary">
            {[report?.area_text, formatDate(rescueCase.updated_at, locale)]
              .filter(Boolean)
              .join(' · ')}
          </Txt>
          <Btn
            kind="secondary"
            label={t('dash-work:rescuer.active.open')}
            onPress={() => router.push(`/rescue/cases/${rescueCase.id}` as never)}
          />
        </Card>
      ))}
      <Pager page={page} hasMore={hasMore} onChange={setPage} />
    </LoadGate>
  );
}
