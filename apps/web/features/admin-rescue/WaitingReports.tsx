'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Modal } from '@pranora/ui';
import { listWaitingRescueReports, type UrgentRescueReportItem } from '@pranora/api';
import { useLiveData } from '../../hooks/useLiveData';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { demoState } from '../../lib/demoAdmin';
import { ReportSummary } from './ReportSummary';
import { UrgencySelect, type UrgencyChoice } from './UrgencySelect';
import { useRescueAction } from './useRescueAction';

/** Reports waiting for an admin's decision. */
export function WaitingReports() {
  const { t } = useLocale();
  const { showToast } = useToast();
  const act = useRescueAction();
  const [reports, setReports, state] = useLiveData<UrgentRescueReportItem[]>(
    listWaitingRescueReports,
    { empty: [], sample: () => [...demoState().rescue] }
  );
  const [urgency, setUrgency] = useState<UrgencyChoice>('all');
  const [decision, setDecision] = useState<{ id: string; accept: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const shown = reports.filter((report) => urgency === 'all' || report.urgency === urgency);

  const confirm = async () => {
    if (!decision) return;
    setSaving(true);
    try {
      const { sent } = await act({ reportId: decision.id, accept: decision.accept });
      setReports((rows) => rows.filter((row) => row.id !== decision.id));
      const result = decision.accept ? (sent ? 'sent' : 'notSent') : 'dismissed';
      showToast({
        type: result === 'notSent' ? 'warning' : 'success',
        message: t(`dash-admin:rescue.${result}`),
      });
      setDecision(null);
    } catch {
      showToast({ type: 'warning', message: t('dash-admin:rescue.failed') });
    } finally {
      setSaving(false);
    }
  };

  const question = decision?.accept ? 'accept' : 'dismiss';
  return (
    <>
      <div className="sm:max-w-xs">
        <UrgencySelect value={urgency} onChange={setUrgency} />
      </div>
      <LoadGate state={state}>
        {shown.length === 0 ? (
          <EmptyState title={t(`dash-admin:rescue.${reports.length ? 'noMatch' : 'noReports'}`)} />
        ) : (
          <ul className="space-y-4">
            {shown.map((report) => (
              <li key={report.id}>
                <Card className="p-5">
                  <ReportSummary report={report}>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => setDecision({ id: report.id, accept: true })}>
                        {t('dash-admin:rescue.accept')}
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => setDecision({ id: report.id, accept: false })}
                      >
                        {t('dash-admin:rescue.dismiss')}
                      </Button>
                    </div>
                  </ReportSummary>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadGate>
      {decision && (
        <Modal
          isOpen
          onClose={() => setDecision(null)}
          title={t(`dash-admin:rescue.${question}Title`)}
        >
          <p className="text-base text-content-secondary">{t(`dash-admin:rescue.${question}Text`)}</p>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="ghost" onClick={() => setDecision(null)} disabled={saving}>
              {t('common:actions.cancel')}
            </Button>
            <Button
              variant={decision.accept ? 'primary' : 'danger'}
              onClick={confirm}
              isLoading={saving}
            >
              {t(`dash-admin:rescue.${question}`)}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
