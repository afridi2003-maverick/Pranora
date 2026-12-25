'use client';

/**
 * apps/web/app/[locale]/admin/payouts/page.tsx
 * Task: PAY-4 — Admin Provider Payout Disbursement Queue
 * Owner: Afridi | Sprint: S8
 */

import React, { useState } from 'react';
import { formatCurrency, formatDate, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Input, Modal, Textarea } from '@pranora/ui';
import {
  listAdminPayoutQueue,
  processProviderPayout,
  toPage,
  type Page,
  type ProviderPayoutItem,
} from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { useStepBack } from '../../../../hooks/useStepBack';
import { EmptyState, FilterTabs, PageHeading } from '../../../../components/dashboard';
import { PagerButtons } from '../../../../features/provider/PagerButtons';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';
import { demoState, updateDemoRow } from '../../../../lib/demoAdmin';

type PayoutAction = 'completed' | 'rejected' | 'processing';

const PAGE_SIZE = 20;

export default function AdminPayoutsPage() {
  const { t, isBangla, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<'all' | 'pending' | 'processing' | 'completed' | 'rejected'>(
    'all'
  );
  const [selectedItem, setSelectedItem] = useState<ProviderPayoutItem | null>(null);
  const [processing, setProcessing] = useState(false);

  const [page, setPage] = useState(0);
  const [{ items: queue, hasMore }, , loadState] = useLiveData<Page<ProviderPayoutItem>>(
    async (client) =>
      // One more than a page, to know whether another follows
      toPage(
        await listAdminPayoutQueue(client, {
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
            .payouts.filter((row) => filter === 'all' || row.status === filter)
            .slice(page * PAGE_SIZE),
          PAGE_SIZE
        ),
      deps: [filter, page],
    }
  );
  useStepBack(loadState.status, queue.length, page, setPage);

  const handleAction = async (action: PayoutAction, reference: string, adminNote: string) => {
    if (!selectedItem) return;
    setProcessing(true);
    try {
      const change = {
        status: action,
        transaction_reference: reference || selectedItem.transaction_reference,
        notes: adminNote || selectedItem.notes,
      };
      if (isLive) {
        await processProviderPayout(supabase, {
          payoutId: selectedItem.id,
          action,
          reference: reference || undefined,
          notes: adminNote || undefined,
        });
      } else {
        updateDemoRow(demoState().payouts, selectedItem.id, change);
      }
      loadState.reload();

      showToast({
        type: 'success',
        message:
          action === 'completed'
            ? isBangla
              ? 'পে-আউট সফলভাবে বিতরণ করা হয়েছে!'
              : 'Payout marked as completed!'
            : action === 'processing'
              ? isBangla
                ? 'পে-আউট প্রসেসিং অবস্থায় রাখা হয়েছে।'
                : 'Payout set to processing.'
              : isBangla
                ? 'পে-আউট বাতিল করা হয়েছে।'
                : 'Payout rejected.',
      });

      setSelectedItem(null);
    } catch {
      showToast({
        type: 'warning',
        message: isBangla ? 'ত্রুটি হয়েছে' : 'Failed to process payout',
      });
    } finally {
      setProcessing(false);
    }
  };

  const statusLabel = (status: string) =>
    ({
      all: isBangla ? 'সব' : 'All',
      pending: isBangla ? 'অপেক্ষমাণ' : 'Pending',
      processing: isBangla ? 'প্রক্রিয়াধীন' : 'Processing',
      completed: isBangla ? 'সম্পন্ন' : 'Completed',
      rejected: isBangla ? 'বাতিল' : 'Rejected',
    })[status] ?? status;

  return (
    <>
      <PageHeading
        title={isBangla ? 'প্রোভাইডার পে-আউট' : 'Provider payouts'}
        text={
          isBangla
            ? 'যাচাইকৃত ক্লিনিক ও সেবাদাতাদের টাকা পাঠানোর তালিকা।'
            : 'Money to send to verified clinics and service providers.'
        }
      />
      <FilterTabs
        label={isBangla ? 'অবস্থা' : 'Status'}
        value={filter}
        onChange={(value) => {
          setPage(0);
          setFilter(value);
        }}
        options={(['all', 'pending', 'processing', 'completed', 'rejected'] as const).map(
          (value) => ({
            value,
            label: statusLabel(value),
          })
        )}
      />

      {/* Queue List */}
      <LoadGate state={loadState}>
        {queue.length === 0 ? (
          <EmptyState
            title={
              isBangla ? 'এই তালিকায় কোনো পে-আউট অনুরোধ নেই' : 'No payout requests in this view.'
            }
          />
        ) : (
          <div className="space-y-3">
            {queue.map((item) => {
              const isPending = item.status === 'pending';
              const isProcessing = item.status === 'processing';
              return (
                <Card key={item.id} className="p-4 border-stroke-subtle space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-content-primary">
                          {item.provider_name || (isBangla ? 'সেবাদাতা' : 'Provider')}
                        </span>
                        <Chip
                          variant="status"
                          statusType={
                            item.status === 'completed'
                              ? 'completed'
                              : item.status === 'rejected'
                                ? 'neutral'
                                : 'pending'
                          }
                          label={statusLabel(item.status)}
                        />
                        <span className="text-sm uppercase text-content-secondary">
                          · {t(`common:payMethod.${item.payout_method}`)}
                        </span>
                      </div>
                      <p className="text-sm text-content-secondary mt-1">
                        {item.account_details?.accountNumber && (
                          <span>
                            {isBangla ? 'অ্যাকাউন্ট' : 'Account'}:{' '}
                            <strong className="text-content-primary">
                              {item.account_details.accountNumber}
                            </strong>{' '}
                            ·{' '}
                          </span>
                        )}
                        {item.account_details?.bankName && (
                          <span>
                            {isBangla ? 'ব্যাংক' : 'Bank'}: {item.account_details.bankName} ·{' '}
                          </span>
                        )}
                        {formatDate(item.created_at, locale)}
                      </p>
                      {item.notes && (
                        <p className="text-sm text-content-secondary mt-1 italic">
                          &ldquo;{item.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="sm:text-right">
                      <span className="text-xl font-bold text-content-primary">
                        {formatCurrency(item.net_amount, locale)}
                      </span>
                      {item.transaction_reference && (
                        <p className="font-mono text-sm text-content-secondary">
                          {isBangla ? 'রেফারেন্স' : 'Reference'}: {item.transaction_reference}
                        </p>
                      )}
                    </div>
                  </div>

                  {(isPending || isProcessing) && (
                    <div className="flex justify-end gap-2 pt-2 border-t border-stroke-subtle">
                      <Button variant="secondary" onClick={() => setSelectedItem(item)}>
                        {isBangla ? 'টাকা পাঠানো নথিভুক্ত করুন' : 'Record payout'}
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
          title={isBangla ? 'পে-আউট বিতরণ নিশ্চিতকরণ' : 'Confirm Payout Disbursement'}
        >
          <div className="space-y-4">
            <div className="bg-app-elevated p-3 rounded-xl text-xs space-y-1">
              <p>
                <strong>{selectedItem.provider_name}</strong>
              </p>
              <p>
                {isBangla ? 'টাকা' : 'Amount'}:{' '}
                <strong>{formatCurrency(selectedItem.net_amount, locale)}</strong> (
                {t(`common:payMethod.${selectedItem.payout_method}`)})
              </p>
              <p>
                {isBangla ? 'অ্যাকাউন্ট' : 'Account'}: {selectedItem.account_details?.accountNumber}
              </p>
            </div>

            <PayoutForm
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

interface PayoutFormProps {
  processing: boolean;
  onCancel: () => void;
  onAction: (action: PayoutAction, reference: string, adminNote: string) => void;
}

/** Starts empty for every payout, so one payout's reference is never saved on another. */
function PayoutForm({ processing, onCancel, onAction }: PayoutFormProps) {
  const { isBangla } = useLocale();
  const [reference, setReference] = useState('');
  const [adminNote, setAdminNote] = useState('');

  return (
    <>
      <div>
        <label
          htmlFor="payouts-1"
          className="mb-1 block text-sm font-semibold text-content-primary"
        >
          {isBangla
            ? 'ব্যাংক / বিকাশ লেনদেন রেফারেন্স *'
            : 'Transaction Reference / Txn ID *'}
        </label>
        <Input
          id="payouts-1"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="e.g. BK-TRN-998811 or BEFTN-12345"
          className="w-full"
        />
      </div>

      <div>
        <label
          htmlFor="payouts-2"
          className="mb-1 block text-sm font-semibold text-content-primary"
        >
          {isBangla ? 'নোট' : 'Admin Note'}
        </label>
        <Textarea
          id="payouts-2"
          value={adminNote}
          onChange={(e) => setAdminNote(e.target.value)}
          placeholder="Disbursed via online portal..."
          rows={2}
          className="w-full"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="ghost" disabled={processing} onClick={onCancel}>
          {isBangla ? 'বাতিল' : 'Cancel'}
        </Button>
        <Button
          variant="danger"
          disabled={processing}
          onClick={() => onAction('rejected', reference.trim(), adminNote.trim())}
        >
          {isBangla ? 'প্রত্যাখ্যান' : 'Reject'}
        </Button>
        <Button
          variant="primary"
          disabled={processing || !reference.trim()}
          onClick={() => onAction('completed', reference.trim(), adminNote.trim())}
        >
          {processing
            ? isBangla
              ? 'প্রসেসিং...'
              : 'Processing...'
            : isBangla
              ? 'বিতরণ সম্পন্ন করুন'
              : 'Mark Completed'}
        </Button>
      </div>
    </>
  );
}
