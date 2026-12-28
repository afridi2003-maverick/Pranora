'use client';

/**
 * apps/web/app/[locale]/admin/refunds/page.tsx
 * Task: PAY-3 — Admin Refund Management Queue
 * Owner: Afridi | Sprint: S8
 */

import React, { useState } from 'react';
import { formatCurrency, formatDate, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Modal, Textarea } from '@pranora/ui';
import {
  listRefundRequests,
  processPaymentRefund,
  toPage,
  type Page,
  type RefundRequestItem,
} from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { useStepBack } from '../../../../hooks/useStepBack';
import { EmptyState, FilterTabs, PageHeading } from '../../../../components/dashboard';
import { PagerButtons } from '../../../../features/provider/PagerButtons';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';
import { demoState, updateDemoRow } from '../../../../lib/demoAdmin';

type RefundAction = 'approved' | 'rejected';

const PAGE_SIZE = 20;

export default function AdminRefundsPage() {
  const { t, isBangla, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<'all' | 'requested' | 'processed' | 'rejected'>('all');
  const [selectedItem, setSelectedItem] = useState<RefundRequestItem | null>(null);
  const [processing, setProcessing] = useState(false);

  const [page, setPage] = useState(0);
  const [{ items: requests, hasMore }, , loadState] = useLiveData<Page<RefundRequestItem>>(
    async (client) =>
      // One more than a page, to know whether another follows
      toPage(
        await listRefundRequests(client, {
          status: filter,
          limit: PAGE_SIZE + 1,
          offset: page * PAGE_SIZE,
        }),
        PAGE_SIZE
      ),
    {
      empty: { items: [], hasMore: false },
      sample: () =>
        toPage(
          demoState()
            .refunds.filter((row) => filter === 'all' || row.refund_status === filter)
            .slice(page * PAGE_SIZE),
          PAGE_SIZE
        ),
      deps: [filter, page],
    }
  );
  useStepBack(loadState.status, requests.length, page, setPage);

  const handleAction = async (action: RefundAction, adminNote: string) => {
    if (!selectedItem) return;
    setProcessing(true);
    try {
      const change = {
        refund_status: action === 'approved' ? ('processed' as const) : ('rejected' as const),
        refund_admin_note: adminNote || null,
        refunded_at: action === 'approved' ? new Date().toISOString() : null,
      };
      if (isLive) {
        await processPaymentRefund(supabase, {
          paymentId: selectedItem.id,
          action,
          adminNote: adminNote || undefined,
        });
      } else {
        updateDemoRow(demoState().refunds, selectedItem.id, change);
      }
      loadState.reload();

      showToast({
        type: 'success',
        message:
          action === 'approved'
            ? isBangla
              ? 'রিফান্ড সফলভাবে প্রসেস করা হয়েছে!'
              : 'Refund approved and processed!'
            : isBangla
              ? 'রিফান্ড অনুরোধ বাতিল করা হয়েছে।'
              : 'Refund request rejected.',
      });

      setSelectedItem(null);
    } catch {
      showToast({
        type: 'warning',
        message: isBangla ? 'ত্রুটি হয়েছে, আবার চেষ্টা করুন' : 'Error processing refund',
      });
    } finally {
      setProcessing(false);
    }
  };

  const statusLabel = (status: string) =>
    ({
      all: isBangla ? 'সব' : 'All',
      requested: isBangla ? 'অপেক্ষমাণ' : 'Pending',
      processed: isBangla ? 'সম্পন্ন' : 'Processed',
      rejected: isBangla ? 'বাতিল' : 'Rejected',
    })[status] ?? status;

  return (
    <>
      <PageHeading
        title={isBangla ? 'রিফান্ড' : 'Refunds'}
        text={
          isBangla
            ? 'বাতিল হওয়া বুকিং ও সেবার টাকা ফেরতের অনুরোধ।'
            : 'Refund requests for cancelled bookings and services.'
        }
      />
      <FilterTabs
        label={isBangla ? 'অবস্থা' : 'Status'}
        value={filter}
        onChange={(value) => {
          setPage(0);
          setFilter(value);
        }}
        options={(['all', 'requested', 'processed', 'rejected'] as const).map((value) => ({
          value,
          label: statusLabel(value),
        }))}
      />

      {/* Content Table / List */}
      <LoadGate state={loadState}>
        {requests.length === 0 ? (
          <EmptyState
            title={isBangla ? 'কোনো রিফান্ড অনুরোধ নেই' : 'No refund requests found in this view'}
          />
        ) : (
          <div className="space-y-3">
            {requests.map((item) => {
              const isPending = item.refund_status === 'requested';
              return (
                <Card key={item.id} className="p-4 border-stroke-subtle space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-content-primary">
                          {item.customer_name || (isBangla ? 'গ্রাহক' : 'Customer')}
                        </span>
                        <span className="text-sm text-content-secondary font-mono">
                          ({item.customer_phone || item.user_id.slice(0, 8)})
                        </span>
                        <Chip
                          variant="status"
                          statusType={
                            isPending
                              ? 'pending'
                              : item.refund_status === 'rejected'
                                ? 'neutral'
                                : 'completed'
                          }
                          label={statusLabel(item.refund_status)}
                        />
                      </div>
                      <p className="text-sm text-content-secondary mt-1">
                        {isBangla ? 'ট্রানজ্যাকশন:' : 'Txn:'}{' '}
                        <span className="font-mono font-semibold">{item.gateway_tran_id}</span> ·{' '}
                        <span className="uppercase">{t(`common:payMethod.${item.method}`)}</span>
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <span className="text-xl font-bold text-content-primary">
                        {formatCurrency(item.refund_amount, locale)}
                      </span>
                      <p className="text-sm text-content-secondary">
                        {formatDate(item.created_at, locale)}
                      </p>
                    </div>
                  </div>

                  {item.refund_reason && (
                    <div className="bg-app-elevated p-2.5 rounded-lg text-sm text-content-secondary">
                      <span className="font-semibold text-content-primary">
                        {isBangla ? 'কারণ:' : 'Reason:'}{' '}
                      </span>
                      {item.refund_reason}
                    </div>
                  )}

                  {item.refund_admin_note && (
                    <p className="text-sm text-content-primary">
                      {isBangla ? 'প্রশাসক নোট:' : 'Admin Note:'} {item.refund_admin_note}
                    </p>
                  )}

                  {isPending && (
                    <div className="flex justify-end gap-2 pt-2 border-t border-stroke-subtle">
                      <Button variant="secondary" onClick={() => setSelectedItem(item)}>
                        {isBangla ? 'পর্যালোচনা ও সিদ্ধান্ত' : 'Review'}
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
        <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      {/* Action Modal */}
      {selectedItem && (
        <Modal
          isOpen
          onClose={() => !processing && setSelectedItem(null)}
          title={isBangla ? 'রিফান্ড প্রক্রিয়াকরণ' : 'Process Refund Request'}
        >
          <div className="space-y-4">
            <p className="text-sm text-content-secondary">
              {selectedItem.customer_name} · {formatCurrency(selectedItem.refund_amount, locale)} (
              {t(`common:payMethod.${selectedItem.method}`)})
            </p>

            <RefundForm
              key={selectedItem.id}
              processing={processing}
              onCancel={() => setSelectedItem(null)}
              onAction={handleAction}
            />
          </div>
        </Modal>
      )}
    </>
  );
}

interface RefundFormProps {
  processing: boolean;
  onCancel: () => void;
  onAction: (action: RefundAction, adminNote: string) => void;
}

/** Starts empty for every refund, so one refund's note is never saved on another. */
function RefundForm({ processing, onCancel, onAction }: RefundFormProps) {
  const { t, isBangla } = useLocale();
  const [adminNote, setAdminNote] = useState('');

  return (
    <>
      <div>
        <label
          htmlFor="refunds-1"
          className="mb-1 block text-sm font-semibold text-content-primary"
        >
          {isBangla ? 'প্রশাসক নোট / bKash রিফান্ড আইডি:' : 'Admin Note / Refund Reference:'}
        </label>
        <Textarea
          id="refunds-1"
          value={adminNote}
          onChange={(e) => setAdminNote(e.target.value)}
          placeholder="e.g. bKash reversal executed manually..."
          rows={3}
          className="w-full"
        />
      </div>

      <p className="text-sm text-warning bg-warning-soft border border-warning-line rounded-lg p-3">
        {t('common:refund.sendMoneyFirst')}
      </p>

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="ghost" disabled={processing} onClick={onCancel}>
          {isBangla ? 'বাতিল' : 'Cancel'}
        </Button>
        <Button
          variant="danger"
          disabled={processing}
          onClick={() => onAction('rejected', adminNote.trim())}
        >
          {isBangla ? 'প্রত্যাখ্যান' : 'Reject'}
        </Button>
        <Button
          variant="primary"
          disabled={processing}
          onClick={() => onAction('approved', adminNote.trim())}
        >
          {processing
            ? isBangla
              ? 'প্রসেসিং...'
              : 'Processing...'
            : isBangla
              ? 'রিফান্ড সম্পন্ন করুন'
              : 'Approve & Refund'}
        </Button>
      </div>
    </>
  );
}
