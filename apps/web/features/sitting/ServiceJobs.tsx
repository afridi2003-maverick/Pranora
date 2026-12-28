'use client';

import React, { useState } from 'react';
import {
  getMyServiceJobs,
  nextJobSteps,
  updateServiceJob,
  type MyServiceJobs,
  type ServiceJob,
  type ServiceJobStatus,
} from '@pranora/api';
import { dhakaDay, formatCurrency, formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, ConfirmModal } from '@pranora/ui';
import { EmptyState, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';

const CHIP = {
  pending: 'pending',
  confirmed: 'confirmed',
  in_progress: 'confirmed',
  completed: 'completed',
  cancelled: 'neutral',
} as const;

const sampleJobs = (): MyServiceJobs => ({
  isWorker: true,
  jobs: [
    {
      kind: 'sitting',
      id: 'demo-job-1',
      service: 'dog_walking',
      startDate: dhakaDay(),
      startTime: '10:00 AM',
      amount: 2,
      totalPrice: 700,
      address: 'Road 0, Dhanmondi, Dhaka',
      notes: null,
      status: 'pending',
      petName: 'Moti',
      ownerName: 'Demo Owner',
      ownerPhone: null,
    },
    {
      kind: 'training',
      id: 'demo-job-2',
      service: 'obedience',
      startDate: dhakaDay(3),
      startTime: '04:00 PM',
      amount: 6,
      totalPrice: 4500,
      address: 'Road 0, Mirpur, Dhaka',
      notes: null,
      status: 'confirmed',
      petName: 'Tommy',
      ownerName: 'Demo Owner',
      ownerPhone: '+8801700000009',
    },
  ],
});

/** A sitter or trainer answers the bookings made with them. */
export function ServiceJobs() {
  const { t, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [data, setData, loadState] = useLiveData<MyServiceJobs>(getMyServiceJobs, {
    empty: { isWorker: false, jobs: [] },
    sample: sampleJobs,
  });
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState<ServiceJob | null>(null);

  async function answer(job: ServiceJob, status: ServiceJobStatus) {
    setBusy(true);
    try {
      if (isLive) {
        await updateServiceJob(supabase, job, status);
        loadState.reload();
      } else {
        setData((prev) => ({
          ...prev,
          jobs: prev.jobs.map((j) => (j.id === job.id ? { ...j, status } : j)),
        }));
      }
      showToast({ type: 'success', message: t('sitting:jobs.saved') });
    } catch {
      showToast({ type: 'warning', message: t('sitting:jobs.failed') });
    } finally {
      setBusy(false);
      setDeclining(null);
    }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <PageHeading title={t('sitting:jobs.title')} text={t('sitting:jobs.text')} />
      <LoadGate state={loadState}>
        {data.jobs.length === 0 ? (
          <EmptyState title={t(`sitting:jobs.${data.isWorker ? 'empty' : 'notWorker'}`)} />
        ) : (
          <ul className="space-y-3">
            {data.jobs.map((job) => (
              <li key={job.id}>
                <Card className="space-y-2 border-stroke-subtle p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="break-words text-base font-semibold text-content-primary">
                      {t(`sitting:jobs.${job.kind}`)} · {jobService(t, job)}
                    </h2>
                    <Chip
                      variant="status"
                      statusType={CHIP[job.status]}
                      label={t(`sitting:bookings.status.${job.status}`)}
                      className="shrink-0"
                    />
                  </div>
                  <p className="text-base text-content-primary">
                    {[
                      formatDate(job.startDate, locale),
                      job.startTime,
                      t(`sitting:jobs.${job.kind === 'sitting' ? 'hours' : 'sessions'}`, {
                        count: formatNumber(job.amount, locale),
                      }),
                      formatCurrency(job.totalPrice, locale),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <div className="space-y-1 break-words text-sm text-content-secondary">
                    {job.ownerName && (
                      <p>{t('sitting:jobs.customer', { name: job.ownerName })}</p>
                    )}
                    {job.petName && <p>{t('sitting:jobs.pet', { name: job.petName })}</p>}
                    <p>{t('sitting:jobs.address', { address: job.address })}</p>
                    {job.notes && <p>{t('sitting:jobs.notes', { notes: job.notes })}</p>}
                    {job.status === 'pending' && <p>{t('sitting:jobs.phoneLater')}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {job.ownerPhone && (
                      <a
                        href={`tel:${job.ownerPhone}`}
                        className="inline-flex min-h-[48px] items-center font-semibold text-accent underline"
                      >
                        {t('sitting:jobs.call', { phone: job.ownerPhone })}
                      </a>
                    )}
                    {nextJobSteps(job, dhakaDay()).map((step) => (
                      <Button
                        key={step}
                        variant={step === 'cancelled' ? 'ghost' : 'primary'}
                        className={step === 'cancelled' ? 'text-danger' : undefined}
                        disabled={busy}
                        onClick={() =>
                          step === 'cancelled' ? setDeclining(job) : void answer(job, step)
                        }
                      >
                        {t(`sitting:jobs.${step as 'confirmed'}`)}
                      </Button>
                    ))}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadGate>
      {declining && (
        <ConfirmModal
          isOpen
          variant="danger"
          loading={busy}
          onClose={() => setDeclining(null)}
          onConfirm={() => void answer(declining, 'cancelled')}
          title={t('sitting:jobs.cancelTitle')}
          message={t('sitting:jobs.cancelText')}
          confirmLabel={t('sitting:jobs.cancelled')}
          cancelLabel={t('common:actions.cancel')}
        />
      )}
    </main>
  );
}

function jobService(t: ReturnType<typeof useLocale>['t'], job: ServiceJob): string {
  return job.kind === 'sitting'
    ? t(`sitting:serviceTypes.${job.service as 'dog_walking'}`)
    : t(`training:specialties.${job.service as 'obedience'}`);
}
