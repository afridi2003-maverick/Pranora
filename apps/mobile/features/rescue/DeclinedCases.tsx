import React from 'react';
import { getMyAssignmentsWithReports, type RescueAssignmentWithReport } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { EmptyCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { StatusTag, Txt } from '../payments/kit';
import { MOCK_ASSIGNMENTS } from './assignmentMockData';
import { CaseCard } from './CaseCard';

const isDeclined = ({ assignment }: RescueAssignmentWithReport) =>
  ['declined', 'withdrawn'].includes(assignment.status);

/** Offers this rescuer turned down, or that were taken back. */
export function DeclinedCases() {
  const { t } = useLocale();
  const { user } = useSession();
  const [items, state] = useLiveData<RescueAssignmentWithReport[]>(
    async (client) => (await getMyAssignmentsWithReports(client, user!.id)).filter(isDeclined),
    { empty: [], sample: MOCK_ASSIGNMENTS.filter(isDeclined) }
  );
  return (
    <LoadGate state={state}>
      {items.length === 0 && <EmptyCard title={t('common:states.empty')} />}
      {items.map(({ assignment, report }) => (
        <CaseCard
          key={assignment.id}
          report={report}
          chip={
            <StatusTag status="" tone="neutral" label={t('dash-work:rescuer.totals.declined')} />
          }
        >
          {!!assignment.decline_reason && (
            <Txt size={15} tone="textSecondary">
              {assignment.decline_reason}
            </Txt>
          )}
        </CaseCard>
      ))}
    </LoadGate>
  );
}
