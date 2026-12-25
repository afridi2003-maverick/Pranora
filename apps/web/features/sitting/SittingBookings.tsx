'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, ConfirmModal, Calendar } from '@pranora/ui';
import {
  SittingBooking,
  listMySittingBookings,
  cancelSittingBooking,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { LoadGate } from '../../components/LoadGate';

interface SittingBookingsProps {
  onRefreshTrigger?: number;
}

export function SittingBookings({ onRefreshTrigger = 0 }: SittingBookingsProps) {
  const { t, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const [bookings, , loadState] = useLiveData<SittingBooking[]>(listMySittingBookings, {
    empty: [],
    sample: () => listMySittingBookings(null),
    deps: [onRefreshTrigger],
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  const handleCancel = (id: string) => {
    setCancelTargetId(id);
  };

  const confirmCancel = async () => {
    if (!cancelTargetId) return;
    setIsCancelling(true);
    setActionError(null);
    try {
      const res = await cancelSittingBooking(
        isLive ? supabase : null,
        cancelTargetId
      );
      if (res.success) {
        setActionSuccess(t('sitting:bookings.cancelledSuccess'));
        loadState.reload();
        setTimeout(() => setActionSuccess(null), 3500);
        setCancelTargetId(null);
      } else {
        setCancelTargetId(null);
        setActionError(t('common:load.actionFailed'));
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const getStatusBadge = (status: SittingBooking['status']) => {
    switch (status) {
      case 'confirmed':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-app-tinted text-accent border border-stroke-medium">
          {t(`sitting:bookings.status.${status}` as any)}
        </span>;
      case 'in_progress':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-app-elevated text-content-primary border border-stroke-medium">
          {t(`sitting:bookings.status.${status}` as any)}
        </span>;
      case 'completed':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-app-elevated text-content-primary border border-stroke-subtle">
          {t(`sitting:bookings.status.${status}` as any)}
        </span>;
      case 'cancelled':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-danger-soft text-danger border border-danger-line">
          {t(`sitting:bookings.status.${status}` as any)}
        </span>;
      case 'pending':
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-soft text-warning border border-warning-line">
          {t(`sitting:bookings.status.pending` as any)}
        </span>;
    }
  };

  if (loadState.status !== 'ready') return <LoadGate state={loadState}>{null}</LoadGate>;

  if (bookings.length === 0) {
    return (
      <div className="py-16 text-center bg-app-elevated rounded-2xl border border-dashed border-stroke-subtle">
        <span className="text-5xl block mb-3"><Calendar className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
        <h4 className="text-lg font-bold text-content-primary mb-1">
          {t('sitting:bookings.empty')}
        </h4>
        <p className="text-sm text-content-secondary max-w-sm mx-auto">
          {isBangla
            ? 'পছন্দের সিটার নির্বাচন করে অ্যাপয়েন্টমেন্ট বুক করুন। আপনার সমস্ত চলমান ও পূর্ববর্তী বুকিং এখানে দেখতে পাবেন।'
            : 'Find and book a verified pet sitter. All your active and completed sitting bookings will appear here.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {actionSuccess && (
        <div className="p-3 bg-app-tinted text-accent rounded-xl text-sm border border-stroke-medium animate-in fade-in">
          {actionSuccess}
        </div>
      )}

      {actionError && (
        <div role="alert" className="p-3 bg-danger-soft text-danger rounded-xl text-sm border border-danger-line">
          {actionError}
        </div>
      )}

      {bookings.map((b) => (
        <Card
          key={b.id}
          className="p-5 border border-stroke-subtle hover:border-stroke-medium transition-all bg-app-card"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stroke-subtle">
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-lg font-bold text-content-primary">
                  {t(`sitting:serviceTypes.${b.service_type}` as any)}
                </span>
                {getStatusBadge(b.status)}
              </div>
              <p className="text-sm text-content-secondary mt-0.5">
                {t('sitting:bookings.sitter')}:{' '}
                <span className="font-semibold text-content-primary">
                  {b.sitter
                    ? isBangla
                      ? b.sitter.full_name_bn
                      : b.sitter.full_name_en
                    : 'Verified Sitter'}
                </span>
              </p>
            </div>
            <div className="text-left sm:text-right">
              <span className="text-xl font-bold text-accent">৳ {formatNumber(b.total_price, isBangla ? 'bn' : 'en')}</span>
              <p className="text-xs text-content-secondary">
                ({t(`sitting:modal.${b.payment_method}` as any)})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3 text-xs text-content-secondary">
            <div>
              <span className="font-semibold block text-content-primary">
                {t('sitting:bookings.dateTime')}:
              </span>
              <span>
                {b.start_date} | {b.start_time}
              </span>
            </div>
            <div>
              <span className="font-semibold block text-content-primary">
                {t('sitting:bookings.duration')}:
              </span>
              <span>
                {isBangla ? `${formatNumber(b.duration_hours, 'bn')} ঘণ্টা` : `${b.duration_hours} hours`}
              </span>
            </div>
            <div>
              <span className="font-semibold block text-content-primary">
                {t('sitting:bookings.address')}:
              </span>
              <span className="truncate block" title={b.address}>
                {b.address}
              </span>
            </div>
          </div>

          {b.notes && (
            <div className="bg-app-elevated p-2.5 rounded-lg text-xs text-content-secondary mt-1 mb-2">
              <span className="font-medium text-content-primary">{isBangla ? 'নোট: ' : 'Note: '}</span>
              {b.notes}
            </div>
          )}

          {b.status === 'pending' && (
            <div className="pt-2 flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleCancel(b.id)}
                className="text-danger border-danger-line hover:bg-danger-soft hover:border-danger-line"
              >
                {t('sitting:bookings.cancelBtn')}
              </Button>
            </div>
          )}
        </Card>
      ))}

      <ConfirmModal
        isOpen={Boolean(cancelTargetId)}
        onClose={() => setCancelTargetId(null)}
        onConfirm={confirmCancel}
        title={isBangla ? 'বুকিং বাতিল করবেন?' : 'Cancel Sitting Booking?'}
        message={
          isBangla
            ? 'আপনি কি নিশ্চিত যে এই সিটিং বুকিংটি বাতিল করতে চান?'
            : 'Are you sure you want to cancel this sitting booking?'
        }
        confirmLabel={isBangla ? 'বাতিল করুন' : 'Cancel Booking'}
        cancelLabel={isBangla ? 'ফিরে যান' : 'Keep'}
        variant="danger"
        loading={isCancelling}
      />
    </div>
  );
}
