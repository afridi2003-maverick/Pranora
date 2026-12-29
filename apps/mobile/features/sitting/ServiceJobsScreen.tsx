import React, { useState } from 'react';
import { Linking } from 'react-native';
import {
  getMyServiceJobs,
  nextJobSteps,
  updateServiceJob,
  type MyServiceJobs,
  type ServiceJob,
  type ServiceJobStatus,
} from '@pranora/api';
import { dhakaDay, formatCurrency, formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { Btn, Card, Dialog, Notice, Page, StatusTag, Txt } from '../payments/kit';

const NO_JOBS: MyServiceJobs = { isWorker: false, jobs: [] };

/** A sitter or trainer answers the bookings made with them. */
export function ServiceJobsScreen() {
  const { t, locale } = useLocale();
  const [data, state] = useLiveData<MyServiceJobs>(getMyServiceJobs, { empty: NO_JOBS, sample: NO_JOBS });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [declining, setDeclining] = useState<ServiceJob | null>(null);

  const answer = async (job: ServiceJob, status: ServiceJobStatus) => {
    setBusy(true);
    const { error } = await state.save(
      (client) => updateServiceJob(client, job, status),
      () => t('sitting:jobs.failed')
    );
    setBusy(false);
    setDeclining(null);
    setNotice(error ?? t('sitting:jobs.saved'));
  };

  return (
    <LoadGate state={state}>
      <Page title={t('sitting:jobs.title')} subtitle={t('sitting:jobs.text')}>
        <Notice text={notice} />
        {data.jobs.length === 0 && (
          <Card>
            <Txt>{t(`sitting:jobs.${data.isWorker ? 'empty' : 'notWorker'}`)}</Txt>
          </Card>
        )}
        {data.jobs.map((job) => (
          <Card key={job.id}>
            <Txt size={16} bold>
              {t(`sitting:jobs.${job.kind}`)}
              {' · '}
              {job.kind === 'sitting'
                ? t(`sitting:serviceTypes.${job.service as 'dog_walking'}`)
                : t(`training:specialties.${job.service as 'obedience'}`)}
            </Txt>
            <StatusTag status={job.status} label={t(`sitting:bookings.status.${job.status}`)} />
            <Txt>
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
            </Txt>
            {job.ownerName && <Txt>{t('sitting:jobs.customer', { name: job.ownerName })}</Txt>}
            {job.petName && <Txt>{t('sitting:jobs.pet', { name: job.petName })}</Txt>}
            <Txt>{t('sitting:jobs.address', { address: job.address })}</Txt>
            {job.notes && <Txt>{t('sitting:jobs.notes', { notes: job.notes })}</Txt>}
            {job.status === 'pending' && <Txt tone="textSecondary">{t('sitting:jobs.phoneLater')}</Txt>}
            {job.ownerPhone && (
              <Btn
                kind="secondary"
                label={t('sitting:jobs.call', { phone: job.ownerPhone })}
                onPress={() => void Linking.openURL(`tel:${job.ownerPhone}`)}
              />
            )}
            {nextJobSteps(job, dhakaDay()).map((step) => (
              <Btn
                key={step}
                kind={step === 'cancelled' ? 'secondary' : 'primary'}
                label={t(`sitting:jobs.${step as 'confirmed'}`)}
                disabled={busy}
                onPress={() => (step === 'cancelled' ? setDeclining(job) : void answer(job, step))}
              />
            ))}
          </Card>
        ))}
        {declining && (
          <Dialog title={t('sitting:jobs.cancelTitle')} onClose={() => setDeclining(null)}>
            <Txt>{t('sitting:jobs.cancelText')}</Txt>
            <Btn
              kind="danger"
              label={t('sitting:jobs.cancelled')}
              disabled={busy}
              onPress={() => void answer(declining, 'cancelled')}
            />
            <Btn
              kind="secondary"
              label={t('common:actions.cancel')}
              disabled={busy}
              onPress={() => setDeclining(null)}
            />
          </Dialog>
        )}
      </Page>
    </LoadGate>
  );
}
