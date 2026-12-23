'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Modal, Textarea } from '@pranora/ui';
import { listRescueOffers, respondToAssignment, type RescueAssignmentWithReport } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { CaseSummary } from './CaseSummary';
import { sampleOffers } from './sampleData';

const REASONS = ['far', 'busy', 'transport', 'unavailable', 'other'] as const;

/** Cases waiting for an answer. The phone and exact place come only after accepting. */
export function OfferList({ version, onChanged }: { version: number; onChanged: () => void }) {
  const { t } = useLocale();
  const { supabase, user, isLive } = useSession();
  const [offers, setOffers, loadState] = useLiveData<RescueAssignmentWithReport[]>(
    (client) => listRescueOffers(client, user!.id),
    { empty: [], sample: sampleOffers, deps: [version] }
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [declining, setDeclining] = useState<string | null>(null);
  const [reason, setReason] = useState<(typeof REASONS)[number]>('far');
  const [other, setOther] = useState('');

  async function answer(assignmentId: string, accept: boolean, declineReason?: string) {
    setBusy(true);
    setFailed(false);
    try {
      if (isLive) {
        await respondToAssignment(supabase, assignmentId, accept, declineReason);
        onChanged();
      } else {
        setOffers((prev) => prev.filter((o) => o.assignment.id !== assignmentId));
      }
    } catch {
      // Most often the case was closed or given to someone else, so show what is still open.
      setFailed(true);
      loadState.reload();
    } finally {
      setBusy(false);
      setDeclining(null);
      setOther('');
    }
  }

  return (
    <div className="space-y-3">
      {failed && (
        <p role="alert" className="p-3 rounded-xl border border-danger-line bg-danger-soft text-danger text-sm">
          {t('dash-work:rescuer.offers.failed')}
        </p>
      )}
      <LoadGate state={loadState}>
        {offers.length === 0 ? (
          <Card className="p-6 text-center text-content-secondary">{t('dash-work:rescuer.offers.empty')}</Card>
        ) : (
          <>
            <p className="text-sm text-content-secondary">{t('dash-work:rescuer.offers.hint')}</p>
            <ul className="space-y-3">
              {offers.map(({ assignment, report }) => (
                <li key={assignment.id}>
                  <Card className="p-4 sm:p-5 space-y-3">
                    <CaseSummary report={report} />
                    {report.description && (
                      <p className="text-sm text-content-primary break-words">{report.description}</p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Button size="sm" disabled={busy} onClick={() => answer(assignment.id, true)}>
                        {t('dash-work:rescuer.offers.accept')}
                      </Button>
                      <Button
                        size="sm"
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
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!declining) return;
            answer(
              declining,
              false,
              reason === 'other' ? other.trim() : t(`dash-work:rescuer.offers.reasons.${reason}`)
            );
          }}
        >
          <fieldset>
            <legend className="text-sm text-content-secondary">{t('dash-work:rescuer.offers.declineText')}</legend>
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
            <Button type="button" size="sm" variant="ghost" onClick={() => setDeclining(null)}>
              {t('dash-work:rescuer.back')}
            </Button>
            <Button type="submit" size="sm" disabled={busy || (reason === 'other' && !other.trim())}>
              {t('dash-work:rescuer.offers.decline')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
