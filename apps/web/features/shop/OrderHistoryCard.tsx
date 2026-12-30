'use client';

import React, { useState } from 'react';
import { awaitsApproval, needsAdvance } from '@pranora/api';
import { formatCurrency, formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { AlertTriangle, Button, Card, Modal, Package, Textarea } from '@pranora/ui';
import type { OnlineMethod, TrackedOrder } from '@pranora/validation';
import { AdvanceSummary } from './AdvanceSummary';
import { OrderProgress } from './OrderProgress';
import { WalletPicker } from './WalletPicker';

interface OrderHistoryCardProps {
  order: TrackedOrder;
  onCancelOrder?: (orderId: string, reason: string) => Promise<void>;
  /** Opens the payment page. Throws when it cannot. */
  onPayAdvance?: (orderId: string, method: OnlineMethod) => Promise<void>;
}

export function OrderHistoryCard({ order, onCancelOrder, onPayAdvance }: OrderHistoryCardProps) {
  const { t, isBangla, locale } = useLocale();
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [wallet, setWallet] = useState<OnlineMethod>('bkash');
  const [payFailed, setPayFailed] = useState(false);
  const isAwaitingAdvance = needsAdvance(order);

  const payAdvance = async () => {
    setPayFailed(false);
    setIsPaying(true);
    try {
      await onPayAdvance?.(order.id, wallet);
    } catch (err) {
      console.error('Advance could not be started', err);
      setPayFailed(true);
      setIsPaying(false);
    }
  };

  const statusConfig: Record<
    string,
    { labelBn: string; labelEn: string; className: string }
  > = {
    placed: {
      labelBn: 'গৃহীত হয়েছে',
      labelEn: 'Placed',
      className: 'bg-app-elevated text-content-primary',
    },
    confirmed: {
      labelBn: 'নিশ্চিত হয়েছে',
      labelEn: 'Confirmed',
      className: 'bg-warning-soft text-warning',
    },
    shipped: {
      labelBn: 'পথে আছে',
      labelEn: 'Shipped',
      className: 'bg-app-elevated text-content-primary',
    },
    delivered: {
      labelBn: 'ডেলিভারি সম্পন্ন',
      labelEn: 'Delivered',
      className: 'bg-app-tinted text-accent',
    },
    cancelled: {
      labelBn: 'বাতিলকৃত',
      labelEn: 'Cancelled',
      className: 'bg-danger-soft text-danger',
    },
    returned: {
      labelBn: 'ফেরত এসেছে',
      labelEn: 'Returned',
      className: 'bg-app-elevated text-content-primary',
    },
  };

  const statusInfo = statusConfig[order.status] ?? {
    labelBn: 'গৃহীত হয়েছে',
    labelEn: 'Placed',
    className: 'bg-app-elevated text-content-primary',
  };

  const canCancel = ['placed', 'confirmed'].includes(order.status) && onCancelOrder;

  const handleConfirmCancel = async () => {
    if (!onCancelOrder) return;
    setIsCancelling(true);
    try {
      await onCancelOrder(order.id, cancelReason || 'Customer requested cancellation');
      setIsCancelModalOpen(false);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <Card>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stroke-subtle pb-3">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          <span className="font-mono font-bold text-sm text-content-primary">{order.code}</span>
          <span className="text-sm text-content-secondary">• {formatDate(order.created_at, locale)}</span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 text-sm font-semibold px-2.5 py-0.5 rounded-full ${statusInfo.className}`}
          >
            {isBangla ? statusInfo.labelBn : statusInfo.labelEn}
          </span>
        </div>
      </div>

      <OrderProgress status={order.status} />

      {/* Items preview */}
      <div className="py-3 divide-y divide-stroke-subtle">
        {order.items && order.items.length > 0 ? (
          order.items.map((it) => (
            <div key={it.id} className="py-2 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 max-w-[70%]">
                <span className="font-medium text-content-primary break-words">
                  {it.product
                    ? isBangla
                      ? it.product.name_bn
                      : it.product.name_en
                    : isBangla
                    ? 'পোষা প্রাণীর পণ্য'
                    : 'Pet Product'}
                </span>
                <span className="text-content-secondary shrink-0">× {formatNumber(it.quantity, locale)}</span>
              </div>
              <span className="font-semibold text-content-primary">
                {formatCurrency(it.unit_price * it.quantity, locale)}
              </span>
            </div>
          ))
        ) : (
          <p className="text-sm text-content-secondary py-2">
            {isBangla ? 'পণ্য তথ্যাবলি সংরক্ষিত' : 'Order items'}
          </p>
        )}
      </div>

      {isAwaitingAdvance && (
        <div className="mb-3 space-y-3 rounded-xl border border-warning-line bg-warning-soft p-3">
          <p className="font-bold text-warning">{t('services:shop.advance.waitingTitle')}</p>
          <p className="text-base text-content-primary">{t('services:shop.advance.waiting')}</p>
          <AdvanceSummary advance={Number(order.advance_amount)} total={Number(order.total)} />
          {payFailed && (
            <p role="alert" className="text-base text-danger">
              {t('services:shop.advance.payFailed')}
            </p>
          )}
          {onPayAdvance && <WalletPicker value={wallet} onChange={setWallet} />}
          {onPayAdvance && (
            <Button isLoading={isPaying} onClick={payAdvance}>
              {t('services:shop.advance.pay', { amount: formatCurrency(Number(order.advance_amount), locale) })}
            </Button>
          )}
        </div>
      )}
      {awaitsApproval(order) && (
        <div className="mb-3 rounded-xl border border-warning-line bg-warning-soft p-3">
          <p className="font-bold text-warning">{t('services:shop.advance.approvalTitle')}</p>
          <p className="text-base text-content-primary">{t('services:shop.advance.approval')}</p>
        </div>
      )}
      {order.advance_paid_at && (
        <p className="pb-3 text-base text-accent">
          {t('services:shop.advance.paid')}: {formatCurrency(Number(order.advance_amount), locale)}
        </p>
      )}

      {/* Footer & Total */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stroke-subtle pt-3">
        <div className="text-sm text-content-secondary">
          <span>{isBangla ? 'পেমেন্ট:' : 'Payment:'} </span>
          <span className="font-semibold text-content-primary">
            {t(`dash-work:vendor.orders.${order.payment_method === 'cash' ? 'cash' : 'online'}`)}
          </span>
          <span className="mx-1">•</span>
          <span
            className={
              order.payment_status === 'paid'
                ? 'text-accent font-medium'
                : 'text-warning font-medium'
            }
          >
            {t(`dash-work:vendor.payment.${order.payment_status}`)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-sm text-content-secondary mr-1.5">
              {isBangla ? 'মোট:' : 'Total:'}
            </span>
            <span className="text-base font-bold text-primary">
              {formatCurrency(order.total, locale)}
            </span>
          </div>

          {canCancel && (
            <Button
              variant="ghost"
              size="sm"
              className="!text-danger hover:!bg-danger-soft"
              onClick={() => setIsCancelModalOpen(true)}
            >
              {isBangla ? 'বাতিল করুন' : 'Cancel'}
            </Button>
          )}
        </div>
      </div>

      {/* Cancel Confirmation Modal */}
      <Modal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        title={isBangla ? 'অর্ডার বাতিলের নিশ্চিতকরণ' : 'Cancel Order Confirmation'}
        variant="center"
        className="max-w-md w-full"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-warning text-sm bg-warning-soft p-3 rounded-lg border border-warning-line">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isBangla
                ? 'অর্ডারটি বাতিল করলে আপনার সংরক্ষিত পণ্যের স্টক পুনরায় ফিরে আসবে।'
                : 'Cancelling this order will release the reserved stock back to the store.'}
            </span>
          </div>

          <div>
            <label htmlFor="order-history-card-1" className="text-sm font-medium text-content-primary block mb-1">
              {isBangla ? 'বাতিলের কারণ লিখুন' : 'Reason for Cancellation'}
            </label>
            <Textarea id="order-history-card-1"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder={isBangla ? 'উদা: ভুলবশত অর্ডার দিয়েছি' : 'e.g. Placed order by mistake'}
              rows={2}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsCancelModalOpen(false)}
            >
              {isBangla ? 'ফিরে যান' : 'Go Back'}
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isCancelling}
              onClick={handleConfirmCancel}
            >
              {isBangla ? 'অর্ডার বাতিল করুন' : 'Confirm Cancel'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
