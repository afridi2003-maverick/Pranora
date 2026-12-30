import React, { useState } from 'react';
import {
  listRescueOffers,
  respondToAssignment,
  type RescueAssignmentWithReport,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { EmptyCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { Btn, Choices, Dialog, Notice, Txt } from '../payments/kit';
import { MOCK_ASSIGNMENTS } from './assignmentMockData';
import { CaseCard } from './CaseCard';
import type { RescuerPageContext } from './RescuerPage';

const REASONS = ['far', 'busy', 'transport', 'unavailable', 'other'] as const;

/** Cases waiting for an answer. The phone and exact place come only after accepting. */
export function OfferList({ version, onChanged }: RescuerPageContext) {
  const { t } = useLocale();
  const { user } = useSession();
  const text = (key: string) => t(`dash-work:rescuer.offers.${key}`);
  const [offers, state] = useLiveData<RescueAssignmentWithReport[]>(
    (client) => listRescueOffers(client, user!.id),
    {
      empty: [],
      sample: MOCK_ASSIGNMENTS.filter(({ assignment }) => assignment.status === 'offered'),
      deps: [version],
    }
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [declining, setDeclining] = useState<string | null>(null);

  const answer = async (assignmentId: string, accept: boolean, reason?: string) => {
    setBusy(true);
    setNotice(null);
    // Most often a failure means the case was closed or given to someone else
    const { error } = await state.save(
      async (client) => void (await respondToAssignment(client, assignmentId, accept, reason)),
      () => text('failed')
    );
    setBusy(false);
    setDeclining(null);
    setNotice(error ?? text(accept ? 'accepted' : 'declined'));
    onChanged();
  };

  return (
    <>
      <Notice text={notice} />
      <LoadGate state={state}>
        {offers.length === 0 ? (
          <EmptyCard title={text('empty')} />
        ) : (
          <>
            <Txt size={15} tone="textSecondary">
              {text('hint')}
            </Txt>
            {offers.map(({ assignment, report }) => (
              <CaseCard
                key={assignment.id}
                report={report}
                actions={
                  <>
                    <Btn
                      label={text('accept')}
                      disabled={busy}
                      onPress={() => void answer(assignment.id, true)}
                    />
                    <Btn
                      kind="secondary"
                      label={text('decline')}
                      disabled={busy}
                      onPress={() => setDeclining(assignment.id)}
                    />
                  </>
                }
              >
                {!!report.description && <Txt size={15}>{report.description}</Txt>}
              </CaseCard>
            ))}
          </>
        )}
      </LoadGate>
      {declining && (
        <DeclineDialog
          busy={busy}
          onClose={() => setDeclining(null)}
          onSubmit={(reason) => void answer(declining, false, reason)}
        />
      )}
    </>
  );
}

interface DeclineDialogProps {
  busy: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}

function DeclineDialog({ busy, onClose, onSubmit }: DeclineDialogProps) {
  const { t } = useLocale();
  const text = (key: string) => t(`dash-work:rescuer.offers.${key}`);
  const [reason, setReason] = useState<(typeof REASONS)[number]>('far');
  const [other, setOther] = useState('');
  return (
    <Dialog title={text('declineTitle')} onClose={() => !busy && onClose()}>
      <Txt size={15} tone="textSecondary">
        {text('declineText')}
      </Txt>
      <Choices
        value={reason}
        onChange={setReason}
        options={REASONS.map((id) => ({ id, label: text(`reasons.${id}`) }))}
      />
      {reason === 'other' && (
        <AppTextField
          label={text('otherReason')}
          value={other}
          onChangeText={setOther}
          maxLength={300}
          multiline
        />
      )}
      <Btn
        label={text('decline')}
        disabled={busy || (reason === 'other' && !other.trim())}
        onPress={() => onSubmit(reason === 'other' ? other.trim() : text(`reasons.${reason}`))}
      />
      <Btn kind="secondary" label={t('dash-work:rescuer.back')} disabled={busy} onPress={onClose} />
    </Dialog>
  );
}
