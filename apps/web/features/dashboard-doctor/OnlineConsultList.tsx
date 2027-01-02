'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, ConfirmModal } from '@pranora/ui';
import {
  absentErrorKey,
  acceptErrorKey,
  consultAcceptState,
  declineConsultation,
  consultStatusKey,
  canJoinVisitCall,
  canMarkConsultAbsent,
  listDoctorOnlineConsults,
  markConsultOwnerAbsent,
  type DoctorConsultQuery,
  type DoctorOnlineConsult,
  type Page,
} from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { formatDateTime } from '../../lib/booking';
import { changeDemoConsult, demoConsults } from '../../lib/demoWork';
import { PrescriptionSummary } from '../health/PrescriptionSummary';
import { PagerButtons } from '../provider/PagerButtons';
import type { DoctorPageContext } from './DoctorPage';

const CHIP: Record<
  DoctorOnlineConsult['status'],
  'pending' | 'confirmed' | 'completed' | 'neutral'
> = {
  pending_payment: 'pending',
  confirmed: 'confirmed',
  in_call: 'confirmed',
  completed: 'completed',
  cancelled: 'neutral',
};

const consultCallOpen = (status: DoctorOnlineConsult['status']) =>
  status === 'confirmed' || status === 'in_call';

interface OnlineConsultListProps extends Pick<
  DoctorPageContext,
  'version' | 'onChanged' | 'onOpenPatient'
> {
  vetId: string;
  query: DoctorConsultQuery;
  emptyText: string;
}

/** Consultations booked with this vet. A waiting one can be accepted, and a confirmed one can be joined around its time. */
export function OnlineConsultList({
  vetId,
  query,
  emptyText,
  version,
  onChanged,
  onOpenPatient,
}: OnlineConsultListProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive, authFetch } = useSession();
  const { showToast } = useToast();
  const now = useNow();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<DoctorOnlineConsult | null>(null);
  const [absent, setAbsent] = useState<DoctorOnlineConsult | null>(null);
  const [page, setPage] = useState(0);
  const [{ items, hasMore }, , loadState] = useLiveData<Page<DoctorOnlineConsult>>(
    (client) => listDoctorOnlineConsults(client, vetId, { ...query, page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => demoConsults({ ...query, page }),
      deps: [vetId, page, version],
    }
  );
  useStepBack(loadState.status, items.length, page, setPage);

  const answer = async (consult: DoctorOnlineConsult, accepted: boolean) => {
    setBusyId(consult.id);
    try {
      let email = 'demo';
      if (!isLive) {
        changeDemoConsult(consult.id, { status: accepted ? 'confirmed' : 'cancelled' });
      } else if (!accepted) await declineConsultation(supabase, consult.id);
      else {
        // The server also emails the owner when and where to join
        const res = await authFetch('/api/consultations/accept', {
          method: 'POST',
          body: JSON.stringify({ consultationId: consult.id }),
        });
        const reply = (await res.json()) as { email: string; error?: string };
        if (!res.ok) throw new Error(reply.error);
        ({ email } = reply);
      }
      const reached = email === 'sent' || email === 'demo';
      showToast({
        type: reached || !accepted ? 'success' : 'warning',
        message: accepted
          ? `${t('dash-work:doctor.accept.done')} ${t(`dash-work:doctor.${reached ? 'acceptOnlineEmail' : 'acceptEmail'}.${email}`)}`
          : t('dash-work:doctor.declineOnline.done'),
      });
      onChanged();
    } catch (err) {
      showToast({
        type: 'warning',
        message: t(`dash-work:doctor.accept.errors.${acceptErrorKey(err)}`),
      });
    } finally {
      setBusyId(null);
      setDeclining(null);
      loadState.reload();
    }
  };

  const closeAbsent = async (consult: DoctorOnlineConsult) => {
    setBusyId(consult.id);
    try {
      const paid = isLive
        ? await markConsultOwnerAbsent(supabase, consult.id)
        : consult.paymentStatus === 'paid';
      if (!isLive) {
        changeDemoConsult(consult.id, {
          status: 'cancelled',
          ownerAbsentAt: new Date().toISOString(),
        });
      }
      showToast({
        type: 'success',
        message: t(`dash-work:doctor.absent.${paid ? 'donePaid' : 'done'}`),
      });
      onChanged();
    } catch (err) {
      showToast({
        type: 'warning',
        message: t(`dash-work:doctor.absent.errors.${absentErrorKey(err)}`),
      });
      loadState.reload();
    } finally {
      setBusyId(null);
      setAbsent(null);
    }
  };

  return (
    <LoadGate state={loadState}>
      {items.length === 0 ? (
        <EmptyState title={emptyText} />
      ) : (
        <ul className="space-y-3">
          {items.map((consult) => (
            <li key={consult.id}>
              <Card className="p-4 border-stroke-subtle flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-40 text-base">
                  <h3 className="font-semibold text-content-primary break-words">
                    {consult.petName ?? t('dash-work:doctor.unknownPet')}
                  </h3>
                  <p className="text-content-primary">
                    {formatDateTime(consult.scheduledAt, isBangla)}
                  </p>
                  <p className="text-content-secondary break-words">
                    {[
                      t(
                        consult.callMode === 'video'
                          ? 'calls:room.titleVideo'
                          : 'calls:room.titleAudio'
                      ),
                      consult.ownerName,
                      formatCurrency(consult.feeBdt, locale),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="text-content-primary break-words">{consult.complaint}</p>
                </div>
                <Chip
                  variant="status"
                  statusType={CHIP[consult.status]}
                  label={t(`dash-work:doctor.consultStatus.${consultStatusKey(consult)}`)}
                  className="shrink-0"
                />
                {consultAcceptState(consult, now) !== 'closed' && (
                  <div className="w-full space-y-3">
                    <p className="text-sm text-content-secondary">
                      {t(
                        `dash-work:doctor.accept.${consultAcceptState(consult, now) === 'open' ? 'hint' : 'late'}`,
                        { amount: formatCurrency(consult.feeBdt, locale) }
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {consultAcceptState(consult, now) === 'open' && (
                        <Button
                          className="min-h-[48px]"
                          disabled={busyId !== null}
                          onClick={() => answer(consult, true)}
                        >
                          {t('dash-work:doctor.accept.action')}
                          <span className="sr-only">: {consult.petName}</span>
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        className="min-h-[48px]"
                        disabled={busyId !== null}
                        onClick={() => setDeclining(consult)}
                      >
                        {t('dash-work:doctor.actions.decline')}
                        <span className="sr-only">: {consult.petName}</span>
                      </Button>
                    </div>
                  </div>
                )}
                {consultCallOpen(consult.status) && consult.paymentStatus === 'pending' && (
                  <p className="w-full text-sm text-content-primary">
                    {t('dash-work:doctor.accept.feeOwed', {
                      amount: formatCurrency(consult.feeBdt, locale),
                    })}
                  </p>
                )}
                {consultCallOpen(consult.status) &&
                  (canJoinVisitCall(
                    { type: 'online', status: 'confirmed', startsAt: consult.scheduledAt },
                    now
                  ) ? (
                    <Link
                      href={`/${locale}/calls/room?consult=${consult.id}`}
                      className="inline-flex min-h-[48px] w-full items-center justify-center rounded-pill bg-btn-primary px-5 font-medium text-btn-primary-text hover:opacity-90 sm:w-auto"
                    >
                      {t('calls:room.join')}
                      <span className="sr-only">: {consult.petName}</span>
                    </Link>
                  ) : (
                    <p className="w-full text-sm text-content-secondary">
                      {t('dash-work:doctor.joinHint')}
                    </p>
                  ))}
                {consultCallOpen(consult.status) && (
                  <p className="w-full text-sm text-content-secondary">
                    {t('dash-work:doctor.callPrescription.callHint')}
                  </p>
                )}
                {consult.prescriptions?.map((record) => (
                  <PrescriptionSummary key={record.id} record={record} />
                ))}
                {consult.status === 'completed' && !consult.prescriptions?.length && (
                  <p className="w-full text-base text-content-secondary">
                    {t('dash-work:doctor.callPrescription.noRx')}
                  </p>
                )}
                {canMarkConsultAbsent(consult, now) && (
                  <Button
                    variant="secondary"
                    className="min-h-[48px]"
                    disabled={busyId !== null}
                    onClick={() => setAbsent(consult)}
                  >
                    {t('dash-work:doctor.absent.action')}
                    <span className="sr-only">: {consult.petName}</span>
                  </Button>
                )}
                {consult.petId && !consult.ownerAbsentAt && (
                  <div className="flex w-full flex-wrap gap-2">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        onOpenPatient(consult.petId!, {
                          kind: 'online',
                          at: consult.scheduledAt,
                          ownerName: consult.ownerName ?? null,
                          ownerPhone: consult.ownerPhone,
                          problem: consult.complaint,
                        })
                      }
                    >
                      {t('dash-work:doctor.actions.patient')}
                      <span className="sr-only">: {consult.petName}</span>
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      <ConfirmModal
        isOpen={Boolean(declining)}
        onClose={() => setDeclining(null)}
        onConfirm={() => declining && answer(declining, false)}
        title={t('dash-work:doctor.decline.title')}
        message={t('dash-work:doctor.declineOnline.text')}
        confirmLabel={t('dash-work:doctor.actions.decline')}
        cancelLabel={t('dash-work:doctor.actions.keep')}
        loading={busyId !== null}
      />
      <ConfirmModal
        isOpen={Boolean(absent)}
        onClose={() => setAbsent(null)}
        onConfirm={() => absent && closeAbsent(absent)}
        title={t('dash-work:doctor.absent.title')}
        message={t('dash-work:doctor.absent.text')}
        confirmLabel={t('dash-work:doctor.absent.action')}
        cancelLabel={t('dash-work:doctor.actions.keep')}
        loading={busyId !== null}
      />
    </LoadGate>
  );
}
