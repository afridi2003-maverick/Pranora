'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Chip, ConfirmModal, Modal } from '@pranora/ui';
import {
  bookingErrorKey,
  canJoinVisitCall,
  completeBooking,
  confirmBooking,
  listDoctorVisits,
  markNoShow,
  rejectBooking,
  startConsultation,
  type BookingStatus,
  type DoctorVisit,
  type DoctorVisitQuery,
  type DoctorWorkplace,
  type Page,
  type TypedSupabaseClient,
} from '@pranora/api';
import { EmptyState, RecordCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { formatDay, formatTime } from '../../lib/booking';
import { changeDemoBooking, demoVisits } from '../../lib/demoWork';
import { PagerButtons } from '../provider/PagerButtons';
import { ReasonForm } from '../provider/ReasonForm';
import type { PatientVisit } from './PatientModal';
import { OFFLINE_TYPES } from './visitTypes';

const STATUS_CHIP: Record<
  BookingStatus,
  { type: 'pending' | 'confirmed' | 'completed' | 'neutral'; key: string }
> = {
  pending: { type: 'pending', key: 'pending' },
  confirmed: { type: 'confirmed', key: 'confirmed' },
  in_progress: { type: 'confirmed', key: 'inProgress' },
  completed: { type: 'completed', key: 'completed' },
  cancelled_by_owner: { type: 'neutral', key: 'cancelledByOwner' },
  cancelled_by_provider: { type: 'neutral', key: 'cancelledByProvider' },
  no_show: { type: 'neutral', key: 'noShow' },
  expired: { type: 'neutral', key: 'expired' },
};

interface VisitListProps {
  workplace: DoctorWorkplace;
  query: DoctorVisitQuery;
  emptyText?: string;
  /** Names the list. Without an emptyText, an empty list is left out together with its heading. */
  heading?: string;
  /** Goes up when a visit changes in another list, so this one loads again. */
  version: number;
  onChanged: () => void;
  onOpenPatient: (petId: string, visit?: PatientVisit) => void;
  onJoinCall: (visit: DoctorVisit) => void;
  /** Shows which serial is being seen and how many are waiting. */
  showQueue?: boolean;
}

export function VisitList({
  workplace,
  query,
  emptyText,
  heading,
  version,
  onChanged,
  onOpenPatient,
  onJoinCall,
  showQueue = false,
}: VisitListProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive, authFetch } = useSession();
  const { showToast } = useToast();
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<DoctorVisit | null>(null);
  const [absent, setAbsent] = useState<DoctorVisit | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const [{ items, hasMore }, , loadState] = useLiveData<Page<DoctorVisit>>(
    (client) => listDoctorVisits(client, workplace, { ...query, page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => demoVisits({ ...query, page }),
      deps: [workplace, page, version],
    }
  );

  // The join button opens and closes with the clock, not only when data loads.
  const hasOnline = items.some((v) => v.type === 'online');
  useEffect(() => {
    if (!hasOnline) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [hasOnline]);

  // Answering the last request on a page must not leave the doctor on an empty one.
  useStepBack(loadState.status, items.length, page, setPage);

  async function change(
    visit: DoctorVisit,
    status: BookingStatus,
    save: (client: TypedSupabaseClient) => Promise<unknown>,
    reason?: string
  ) {
    setBusyId(visit.id);
    try {
      if (isLive) await save(supabase);
      else
        changeDemoBooking(visit.id, {
          status,
          cancelReason: reason ?? null,
        });
      showToast({
        type: 'success',
        message: t(`dash-work:doctor.done.${status}`),
      });
      onChanged();
    } catch (err) {
      showToast({
        type: 'warning',
        message: t(`booking:errors.${bookingErrorKey(err, 'updateFailed')}`),
      });
      loadState.reload();
    } finally {
      setBusyId(null);
      setDeclining(null);
      setAbsent(null);
    }
  }

  /** The server also emails the owner which clinic to come to. */
  async function accept(visit: DoctorVisit) {
    setBusyId(visit.id);
    try {
      let email = 'demo';
      if (isLive) {
        const res = await authFetch('/api/bookings/accept', {
          method: 'POST',
          body: JSON.stringify({ bookingId: visit.id }),
        });
        if (!res.ok) throw new Error(`Booking was not accepted: ${res.status}`);
        ({ email } = (await res.json()) as { email: string });
      } else changeDemoBooking(visit.id, { status: 'confirmed' });
      showToast({
        type: ['sent', 'already', 'demo'].includes(email) ? 'success' : 'warning',
        message: `${t('dash-work:doctor.done.confirmed')} ${t(`dash-work:doctor.acceptEmail.${email}`)}`,
      });
      onChanged();
    } catch {
      showToast({ type: 'warning', message: t('booking:errors.updateFailed') });
      loadState.reload();
    } finally {
      setBusyId(null);
    }
  }

  const serials = items.filter((v) => v.type === 'serial');
  const serving = serials.find((v) => v.status === 'in_progress');
  const waiting = serials.filter((v) => v.status === 'pending' || v.status === 'confirmed').length;

  return (
    <div className="space-y-3">
      <LoadGate state={loadState}>
        {showQueue && serials.length > 0 && (
          <p
            role="status"
            className="p-4 rounded-2xl bg-app-tinted text-content-primary font-semibold"
          >
            {serving?.serialNo != null &&
              `${t('dash-work:doctor.nowServing', { serial: formatNumber(serving.serialNo, locale) })} · `}
            {t('dash-work:doctor.waiting', {
              count: formatNumber(waiting, locale),
            })}
          </p>
        )}

        {heading && items.length > 0 && (
          <h2 className="text-lg font-bold text-content-primary">{heading}</h2>
        )}
        {items.length === 0 ? (
          emptyText && <EmptyState title={emptyText} />
        ) : (
          <ul className="space-y-3">
            {items.map((visit) => {
              const chip = STATUS_CHIP[visit.status];
              const service =
                (isBangla ? visit.serviceNameBn : visit.serviceNameEn) ??
                visit.serviceNameEn ??
                visit.serviceNameBn;
              const { petId } = visit;
              const busy = busyId !== null;
              // No prescriptions for visits in person
              const canPrescribe =
                visit.type === 'online' &&
                workplace.vetId &&
                petId &&
                ['in_progress', 'completed'].includes(visit.status);
              const callOpen =
                visit.type === 'online' && ['confirmed', 'in_progress'].includes(visit.status);

              return (
                <li key={visit.id}>
                  <RecordCard
                    isCurrent={visit.status === 'in_progress'}
                    lead={
                      <p className="w-24 shrink-0 self-start rounded-xl bg-app-elevated px-1 py-2 text-center text-sm text-content-secondary">
                        {visit.startsAt ? (
                          <>
                            <span className="block whitespace-nowrap text-base font-bold tabular-nums text-content-primary">
                              {formatTime(visit.startsAt, isBangla)}
                            </span>{' '}
                            {formatDay(visit.startsAt, isBangla)}
                          </>
                        ) : (
                          t('dash-work:doctor.noTime')
                        )}
                      </p>
                    }
                    title={visit.petName ?? t('dash-work:doctor.unknownPet')}
                    chip={
                      <Chip
                        variant="status"
                        statusType={chip.type}
                        label={t(`booking:status.${chip.key}`)}
                        className="shrink-0"
                      />
                    }
                    actions={
                      <>
                        {visit.status === 'pending' && (
                          <>
                            <Button
                              disabled={busy}
                              onClick={() =>
                                OFFLINE_TYPES.includes(visit.type)
                                  ? accept(visit)
                                  : change(visit, 'confirmed', (c) => confirmBooking(c, visit.id))
                              }
                            >
                              {t('dash-work:doctor.accept.action')}
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={busy}
                              onClick={() => setDeclining(visit)}
                            >
                              {t('dash-work:doctor.actions.decline')}
                            </Button>
                          </>
                        )}
                        {visit.status === 'confirmed' && (
                          <>
                            <Button
                              disabled={busy}
                              onClick={() =>
                                change(visit, 'in_progress', (c) => startConsultation(c, visit.id))
                              }
                            >
                              {t('dash-work:doctor.actions.start')}
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={busy}
                              onClick={() => setAbsent(visit)}
                            >
                              {t('dash-work:doctor.actions.noShow')}
                            </Button>
                          </>
                        )}
                        {visit.status === 'in_progress' && (
                          <Button
                            disabled={busy}
                            onClick={() =>
                              change(visit, 'completed', (c) => completeBooking(c, visit.id))
                            }
                          >
                            {t('dash-work:doctor.actions.complete')}
                          </Button>
                        )}
                        {callOpen && (
                          <Button
                            variant="secondary"
                            disabled={!canJoinVisitCall(visit, now)}
                            onClick={() => onJoinCall(visit)}
                          >
                            {t('dash-work:doctor.actions.join')}
                          </Button>
                        )}
                        {petId && (
                          <Button
                            variant="ghost"
                            onClick={() =>
                              onOpenPatient(petId, {
                                kind: visit.type === 'online' ? 'online' : 'offline',
                                at: visit.startsAt,
                                ownerName: visit.ownerName,
                                ownerPhone: visit.ownerPhone,
                                problem: visit.problemNote,
                                prescribeHref: canPrescribe
                                  ? `/${locale}/provider/prescription?booking=${visit.id}`
                                  : undefined,
                              })
                            }
                          >
                            {t('dash-work:doctor.actions.patient')}
                          </Button>
                        )}
                        {canPrescribe && (
                          <Link
                            href={`/${locale}/provider/prescription?booking=${visit.id}`}
                            className="inline-flex items-center min-h-[48px] px-5 rounded-pill text-base font-medium text-accent hover:bg-app-tinted"
                          >
                            {t('dash-work:doctor.actions.prescribe')}
                          </Link>
                        )}
                      </>
                    }
                  >
                    <p className="break-words text-sm text-content-secondary">
                      {[
                        visit.serialNo != null &&
                          t('dash-work:doctor.serial', {
                            serial: formatNumber(visit.serialNo, locale),
                          }),
                        visit.ownerName,
                        service,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {visit.type !== 'online' && visit.clinicNameEn && (
                      <p className="break-words text-sm text-content-secondary">
                        {t(
                          `dash-work:doctor.${visit.type === 'home_visit' ? 'homeVisitFrom' : 'atClinic'}`,
                          { clinic: (isBangla ? visit.clinicNameBn : null) ?? visit.clinicNameEn }
                        )}
                      </p>
                    )}
                    {visit.problemNote && (
                      <p className="break-words text-base text-content-primary">
                        {visit.problemNote}
                      </p>
                    )}
                    {callOpen && !canJoinVisitCall(visit, now) && (
                      <p className="text-sm text-content-secondary">
                        {t('dash-work:doctor.joinHint')}
                      </p>
                    )}
                  </RecordCard>
                </li>
              );
            })}
          </ul>
        )}

        <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      <Modal
        isOpen={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title={t('dash-work:doctor.decline.title')}
      >
        {declining && (
          <ReasonForm
            key={declining.id}
            label={t('dash-work:doctor.decline.reason')}
            confirmLabel={t('dash-work:doctor.actions.decline')}
            cancelLabel={t('dash-work:doctor.actions.keep')}
            busy={busyId !== null}
            onCancel={() => setDeclining(null)}
            onSubmit={(reason) =>
              change(
                declining,
                'cancelled_by_provider',
                (c) => rejectBooking(c, declining.id, reason),
                reason
              )
            }
          />
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(absent)}
        onClose={() => setAbsent(null)}
        onConfirm={() => absent && change(absent, 'no_show', (c) => markNoShow(c, absent.id))}
        title={t('dash-work:doctor.noShow.title')}
        message={t('dash-work:doctor.noShow.text')}
        confirmLabel={t('dash-work:doctor.actions.noShow')}
        cancelLabel={t('dash-work:doctor.actions.keep')}
        loading={busyId !== null}
      />
    </div>
  );
}
