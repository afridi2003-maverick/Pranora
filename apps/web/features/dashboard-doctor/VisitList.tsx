'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Chip, ConfirmModal, Modal, Textarea } from '@pranora/ui';
import {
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
import { bookingErrorKey, formatDay, formatTime } from '../../lib/booking';
import { changeDemoBooking, demoVisits } from '../../lib/demoWork';
import { PagerButtons } from '../provider/PagerButtons';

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
  emptyText: string;
  /** Goes up when a visit changes in another list, so this one loads again. */
  version: number;
  onChanged: () => void;
  onOpenPatient: (petId: string) => void;
  onJoinCall: (visit: DoctorVisit) => void;
  /** Shows which serial is being seen and how many are waiting. */
  showQueue?: boolean;
}

export function VisitList({
  workplace,
  query,
  emptyText,
  version,
  onChanged,
  onOpenPatient,
  onJoinCall,
  showQueue = false,
}: VisitListProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<DoctorVisit | null>(null);
  const [reason, setReason] = useState('');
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
  useEffect(() => {
    if (loadState.status === 'ready' && items.length === 0 && page > 0) setPage(page - 1);
  }, [loadState.status, items.length, page]);

  async function change(
    visit: DoctorVisit,
    status: BookingStatus,
    save: (client: TypedSupabaseClient) => Promise<unknown>
  ) {
    setBusyId(visit.id);
    try {
      if (isLive) await save(supabase);
      else
        changeDemoBooking(visit.id, {
          status,
          cancelReason: reason.trim() || null,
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
      setReason('');
      setAbsent(null);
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

        {items.length === 0 ? (
          <EmptyState title={emptyText} />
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
              const canPrescribe =
                workplace.vetId && petId && ['in_progress', 'completed'].includes(visit.status);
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
                                change(visit, 'confirmed', (c) => confirmBooking(c, visit.id))
                              }
                            >
                              {t('dash-work:doctor.actions.confirm')}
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
                          <Button variant="ghost" onClick={() => onOpenPatient(petId)}>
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
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!declining || !reason.trim()) return;
            change(declining, 'cancelled_by_provider', (c) =>
              rejectBooking(c, declining.id, reason.trim())
            );
          }}
        >
          <Textarea
            id="doctor-decline-reason"
            label={t('dash-work:doctor.decline.reason')}
            required
            maxLength={300}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDeclining(null)}>
              {t('dash-work:doctor.actions.keep')}
            </Button>
            <Button type="submit" variant="danger" disabled={!reason.trim() || busyId !== null}>
              {t('dash-work:doctor.actions.decline')}
            </Button>
          </div>
        </form>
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
