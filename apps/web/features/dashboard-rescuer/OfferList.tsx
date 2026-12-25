'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Modal, Textarea } from '@pranora/ui';
import {
  listRescueOffers,
  respondToAssignment,
  type RescueAssignmentWithReport,
} from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { answerDemoOffer, demoOffers } from '../../lib/demoWork';
import { CaseSummary } from './CaseSummary';

const REASONS = ['far', 'busy', 'transport', 'unavailable', 'other'] as const;

/** Cases waiting for an answer. The phone and exact place come only after accepting. */
export function OfferList({ version, onChanged }: { version: number; onChanged: () => void }) {
  const { t } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [offers, , loadState] = useLiveData<RescueAssignmentWithReport[]>(
    (client) => listRescueOffers(client, user!.id),
    { empty: [], sample: demoOffers, deps: [version] }
  );
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState<string | null>(null);

  async function answer(assignmentId: string, accept: boolean, declineReason?: string) {
    setBusy(true);
    try {
      if (isLive) await respondToAssignment(supabase, assignmentId, accept, declineReason);
      else answerDemoOffer(assignmentId, accept, declineReason);
      showToast({
        type: 'success',
        message: t(`dash-work:rescuer.offers.${accept ? 'accepted' : 'declined'}`),
      });
    } catch {
      // Most often the case was closed or given to someone else, so show what is still open.
      showToast({
        type: 'warning',
        message: t('dash-work:rescuer.offers.failed'),
      });
    } finally {
      setBusy(false);
      setDeclining(null);
      onChanged();
    }
  }

  return (
    <div className="space-y-3">
      <LoadGate state={loadState}>
        {offers.length === 0 ? (
          <EmptyState title={t('dash-work:rescuer.offers.empty')} />
        ) : (
          <>
            <p className="text-base text-content-secondary">{t('dash-work:rescuer.offers.hint')}</p>
            <ul className="grid gap-3 xl:grid-cols-2 xl:[&>li:only-child]:col-span-2">
              {offers.map(({ assignment, report }) => (
                <li key={assignment.id}>
                  <Card className="flex h-full flex-col gap-3 !p-4">
                    <CaseSummary report={report} />
                    {report.description && (
                      <p className="text-base text-content-primary break-words">
                        {report.description}
                      </p>
                    )}
                    <div className="mt-auto flex flex-wrap gap-2 pt-1">
                      <Button disabled={busy} onClick={() => answer(assignment.id, true)}>
                        {t('dash-work:rescuer.offers.accept')}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => setDeclining(assignment.id)}
                      >
                        {t('dash-work:rescuer.offers.decline')}
                      </Button>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </>
        )}
      </LoadGate>

      <Modal
        isOpen={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title={t('dash-work:rescuer.offers.declineTitle')}
      >
        {declining && (
          <DeclineForm
            key={declining}
            busy={busy}
            onCancel={() => setDeclining(null)}
            onSubmit={(reason) => answer(declining, false, reason)}
          />
        )}
      </Modal>
    </div>
  );
}

interface DeclineFormProps {
  busy: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}

/** Starts fresh for every case, so a reason never carries over to the next one. */
function DeclineForm({ busy, onCancel, onSubmit }: DeclineFormProps) {
  const { t } = useLocale();
  const [reason, setReason] = useState<(typeof REASONS)[number]>('far');
  const [other, setOther] = useState('');

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(
          reason === 'other' ? other.trim() : t(`dash-work:rescuer.offers.reasons.${reason}`)
        );
      }}
    >
      <fieldset>
        <legend className="text-base text-content-secondary">
          {t('dash-work:rescuer.offers.declineText')}
        </legend>
        {REASONS.map((value) => (
          <label
            key={value}
            className="flex items-center gap-3 min-h-[48px] text-content-primary cursor-pointer"
          >
            <input
              type="radio"
              name="decline-reason"
              className="w-5 h-5 accent-green-600"
              checked={reason === value}
              onChange={() => setReason(value)}
            />
            {t(`dash-work:rescuer.offers.reasons.${value}`)}
          </label>
        ))}
      </fieldset>
      {reason === 'other' && (
        <Textarea
          label={t('dash-work:rescuer.offers.otherReason')}
          required
          maxLength={300}
          rows={3}
          value={other}
          onChange={(e) => setOther(e.target.value)}
        />
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('dash-work:rescuer.back')}
        </Button>
        <Button type="submit" disabled={busy || (reason === 'other' && !other.trim())}>
          {t('dash-work:rescuer.offers.decline')}
        </Button>
      </div>
    </form>
  );
}
