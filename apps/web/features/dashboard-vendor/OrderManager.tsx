'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Chip, ConfirmModal, Modal, Package } from '@pranora/ui';
import {
  awaitsApproval,
  cancelShopOrder,
  canCancelOrder,
  canMarkCashReceived,
  cashDue,
  listShopOrders,
  markCashReceived,
  moveShopOrder,
  needsAdvance,
  nextOrderStatus,
  type Page,
  type TypedSupabaseClient,
} from '@pranora/api';
import { OrderStatusSchema, type OrderStatus, type ShopOrder } from '@pranora/validation';
import { EmptyState, FilterTabs, IconTile, RecordCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { formatDateTime } from '../../lib/booking';
import { changeDemoOrder, demoOrders } from '../../lib/demoWork';
import { PagerButtons } from '../provider/PagerButtons';
import { ReasonForm } from '../provider/ReasonForm';
import type { VendorPageContext } from './VendorPage';

const CHIP: Record<OrderStatus, 'pending' | 'confirmed' | 'completed' | 'neutral'> = {
  placed: 'pending',
  confirmed: 'confirmed',
  shipped: 'confirmed',
  delivered: 'completed',
  cancelled: 'neutral',
  returned: 'neutral',
};

interface OrderManagerProps extends VendorPageContext {
  /** Shows the orders with this status, without the filter. */
  only?: OrderStatus;
}

export function OrderManager({ shop, version, onChanged, only }: OrderManagerProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive, authFetch } = useSession();
  const { showToast } = useToast();
  const wantedInLink = OrderStatusSchema.safeParse(useSearchParams()?.get('status'));
  const [status, setStatus] = useState<OrderStatus | 'all'>(
    only ?? (wantedInLink.success ? wantedInLink.data : 'all')
  );
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [approving, setApproving] = useState<ShopOrder | null>(null);
  const [cancelling, setCancelling] = useState<ShopOrder | null>(null);
  const [returning, setReturning] = useState<ShopOrder | null>(null);
  const [collecting, setCollecting] = useState<ShopOrder | null>(null);
  const [busy, setBusy] = useState(false);

  const wanted = status === 'all' ? undefined : status;
  const [{ items, hasMore }, , loadState] = useLiveData<Page<ShopOrder>>(
    (client) => listShopOrders(client, shop.id, { status: wanted, page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => demoOrders(wanted, page),
      deps: [shop.id, status, page, version],
    }
  );
  useStepBack(loadState.status, items.length, page, setPage);
  const open = items.find((o) => o.id === openId);

  async function change(
    order: ShopOrder,
    result: Partial<ShopOrder>,
    save: (client: TypedSupabaseClient) => Promise<unknown>
  ) {
    setBusy(true);
    try {
      if (isLive) await save(supabase);
      else changeDemoOrder(order.id, result);
      showToast({
        type: 'success',
        message: t('dash-work:vendor.orders.updated'),
      });
    } catch (err) {
      const problem =
        err instanceof Error && err.message === 'Order has changed' ? 'changed' : 'failed';
      showToast({ type: 'warning', message: t(`dash-work:vendor.${problem}`) });
      setOpenId(null);
    } finally {
      setBusy(false);
      setCancelling(null);
      setReturning(null);
      setCollecting(null);
      onChanged();
    }
  }

  /** The server also emails the buyer: the receipt, or why the order was refused. */
  async function decide(action: 'approve' | 'refuse' | 'receipt', order: ShopOrder, reason?: string) {
    setBusy(true);
    try {
      let email = 'demo';
      if (isLive) {
        const res = await authFetch('/api/shop/orders', {
          method: 'POST',
          body: JSON.stringify({ orderId: order.id, action, reason }),
        });
        if (!res.ok) {
          const problem = res.status === 409 ? 'changed' : 'failed';
          showToast({ type: 'warning', message: t(`dash-work:vendor.${problem}`) });
          return;
        }
        ({ email } = (await res.json()) as { email: string });
      } else if (action !== 'receipt') {
        changeDemoOrder(order.id, { status: action === 'approve' ? 'confirmed' : 'cancelled' });
      }
      const mail = t(`dash-work:vendor.orders.email.${email}`);
      showToast({
        type: email === 'sent' || email === 'demo' ? 'success' : 'warning',
        message:
          action === 'receipt'
            ? mail
            : `${t(`dash-work:vendor.orders.${action === 'approve' ? 'approved' : 'refused'}`)} ${mail}`,
      });
    } catch {
      showToast({ type: 'warning', message: t('dash-work:vendor.failed') });
    } finally {
      setBusy(false);
      setApproving(null);
      setCancelling(null);
      setOpenId(null);
      onChanged();
    }
  }

  const move = (order: ShopOrder, next: OrderStatus) =>
    change(order, { status: next }, (client) => moveShopOrder(client, order, next));

  const approveButton = (order: ShopOrder) => (
    <Button
      disabled={busy}
      onClick={() => {
        setOpenId(null);
        setApproving(order);
      }}
    >
      {t('dash-work:vendor.orders.approve')}
    </Button>
  );

  function actions(order: ShopOrder) {
    const next = nextOrderStatus(order.status);
    return (
      <div className="flex flex-wrap gap-2">
        {awaitsApproval(order) && approveButton(order)}
        {next && (
          <Button
            variant={next === 'returned' ? 'ghost' : 'primary'}
            disabled={busy}
            onClick={() => {
              if (next !== 'returned') {
                move(order, next);
                return;
              }
              setOpenId(null);
              setReturning(order);
            }}
          >
            {t(`dash-work:vendor.orders.next.${next}`)}
          </Button>
        )}
        {canMarkCashReceived(order) && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setOpenId(null);
              setCollecting(order);
            }}
          >
            {t('dash-work:vendor.orders.cashReceived')}
          </Button>
        )}
        {canCancelOrder(order.status) && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setOpenId(null);
              setCancelling(order);
            }}
          >
            {t('dash-work:vendor.orders.cancel')}
          </Button>
        )}
        {next && (
          <Button variant="ghost" disabled={busy} onClick={() => void decide('receipt', order)}>
            {t(`dash-work:vendor.orders.${order.receipt_sent_at ? 'resendReceipt' : 'sendReceipt'}`)}
          </Button>
        )}
      </div>
    );
  }

  const paymentText = (order: ShopOrder) =>
    needsAdvance(order)
      ? t('services:shop.advance.waitingTitle')
      : awaitsApproval(order)
        ? t('services:shop.advance.approvalTitle')
        : `${t(`dash-work:vendor.orders.${order.payment_method === 'cash' ? 'cash' : 'online'}`)} · ${t(
      `dash-work:vendor.payment.${order.payment_status}`
    )}`;

  return (
    <div className="space-y-4">
      {!only && (
        <FilterTabs
          label={t('dash-work:vendor.orders.filter')}
          value={status}
          onChange={(value) => {
            setPage(0);
            setStatus(value);
          }}
          options={(['all', ...OrderStatusSchema.options] as const).map((value) => ({
            value,
            label:
              value === 'all'
                ? t('dash-work:vendor.orders.all')
                : t(`dash-work:vendor.status.${value}`),
          }))}
        />
      )}

      <LoadGate state={loadState}>
        {items.length === 0 ? (
          <EmptyState
            title={t(
              only ? 'dash-work:vendor.overview.noNewOrders' : 'dash-work:vendor.orders.empty'
            )}
          />
        ) : (
          <ul className="space-y-3">
            {items.map((order) => (
              <li key={order.id}>
                <RecordCard
                  lead={
                    <IconTile
                      Icon={Package}
                      tone={order.status === 'placed' ? 'warning' : 'default'}
                    />
                  }
                  title={order.code}
                  chip={
                    <Chip
                      variant="status"
                      statusType={CHIP[order.status]}
                      label={t(`dash-work:vendor.status.${order.status}`)}
                      className="shrink-0"
                    />
                  }
                  actions={
                    <>
                      <p className="flex-1 text-xl font-bold tabular-nums text-content-primary xl:mr-4">
                        {formatCurrency(order.total, locale)}
                      </p>
                      {awaitsApproval(order) && approveButton(order)}
                      <Button variant="secondary" onClick={() => setOpenId(order.id)}>
                        {t('dash-work:vendor.orders.details')}
                      </Button>
                    </>
                  }
                >
                  <p className="text-sm text-content-secondary">
                    {formatDateTime(order.created_at, isBangla)} ·{' '}
                    {t('dash-work:vendor.orders.count', {
                      count: formatNumber(
                        (order.items ?? []).reduce((sum, i) => sum + i.quantity, 0),
                        locale
                      ),
                    })}
                  </p>
                  <p className="text-sm text-content-secondary">{paymentText(order)}</p>
                </RecordCard>
              </li>
            ))}
          </ul>
        )}
        <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      {open && (
        <Modal isOpen onClose={() => setOpenId(null)} title={open.code}>
          <div className="space-y-5 text-base text-content-primary">
            <Chip
              variant="status"
              statusType={CHIP[open.status]}
              label={t(`dash-work:vendor.status.${open.status}`)}
            />
            <section className="space-y-1">
              <h3 className="font-bold">{t('dash-work:vendor.orders.customer')}</h3>
              <p className="break-words">{open.shipping_address}</p>
              <a
                href={`tel:${open.phone}`}
                aria-label={`${t('dash-work:vendor.orders.phone')} ${open.phone}`}
                className="inline-flex items-center min-h-[48px] text-accent font-semibold"
              >
                {open.phone}
              </a>
              {open.notes && (
                <p className="break-words text-content-secondary">
                  {t('dash-work:vendor.orders.notes')}: {open.notes}
                </p>
              )}
            </section>
            <section className="space-y-2">
              <h3 className="font-bold">{t('dash-work:vendor.orders.items')}</h3>
              <ul className="divide-y divide-stroke-subtle">
                {(open.items ?? []).map((item) => (
                  <li key={item.id} className="py-2 flex justify-between gap-3">
                    <span className="break-words min-w-0">
                      {(isBangla ? item.product?.name_bn : item.product?.name_en) ??
                        t('dash-work:vendor.orders.product')}{' '}
                      × {formatNumber(item.quantity, locale)}
                    </span>
                    <span className="shrink-0">
                      {formatCurrency(item.unit_price * item.quantity, locale)}
                    </span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1 border-t border-stroke-subtle pt-2">
                <Amount
                  label={t('dash-work:vendor.orders.subtotal')}
                  value={formatCurrency(open.subtotal, locale)}
                />
                <Amount
                  label={t('dash-work:vendor.orders.deliveryFee')}
                  value={formatCurrency(open.delivery_fee, locale)}
                />
                <Amount
                  label={t('dash-work:vendor.orders.total')}
                  value={formatCurrency(open.total, locale)}
                  strong
                />
                {Number(open.advance_amount ?? 0) > 0 && (open.advance_paid_at || needsAdvance(open)) && (
                  <>
                    <Amount
                      label={t(`services:shop.advance.${open.advance_paid_at ? 'paid' : 'title'}`)}
                      value={formatCurrency(Number(open.advance_amount), locale)}
                    />
                    {open.advance_paid_at && open.payment_status === 'pending' && (
                      <Amount
                        label={t('services:shop.advance.onDelivery')}
                        value={formatCurrency(cashDue(open), locale)}
                        strong
                      />
                    )}
                  </>
                )}
                <Amount label={t('dash-work:vendor.orders.payment')} value={paymentText(open)} />
              </dl>
              {needsAdvance(open) && (
                <p className="p-3 rounded-xl border border-warning-line bg-warning-soft text-warning">
                  {t('services:shop.advance.notPaid')}
                </p>
              )}
              {awaitsApproval(open) && (
                <p className="p-3 rounded-xl border border-warning-line bg-warning-soft text-warning">
                  {t('dash-work:vendor.orders.waitsForYou')}
                </p>
              )}
              {!needsAdvance(open) &&
                open.payment_method !== 'cash' &&
                open.payment_status === 'pending' &&
                nextOrderStatus(open.status) && (
                  <p className="p-3 rounded-xl border border-warning-line bg-warning-soft text-warning">
                    {t('dash-work:vendor.orders.unpaidOnline')}
                  </p>
                )}
            </section>
            {actions(open)}
          </div>
        </Modal>
      )}

      <Modal
        isOpen={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title={t('dash-work:vendor.orders.cancelTitle')}
      >
        {cancelling && (
          <div className="space-y-4">
            <p className="text-content-primary">{t('dash-work:vendor.orders.cancelText')}</p>
            <ReasonForm
              key={cancelling.id}
              label={t('dash-work:vendor.orders.cancelReason')}
              confirmLabel={t('dash-work:vendor.orders.cancel')}
              cancelLabel={t('dash-work:vendor.orders.keep')}
              busy={busy}
              onCancel={() => setCancelling(null)}
              onSubmit={(reason) =>
                cancelling.status === 'placed'
                  ? decide('refuse', cancelling, reason)
                  : change(cancelling, { status: 'cancelled' }, (client) =>
                      cancelShopOrder(client, cancelling.id, reason)
                    )
              }
            />
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(approving)}
        onClose={() => setApproving(null)}
        onConfirm={() => approving && decide('approve', approving)}
        variant="primary"
        title={t('dash-work:vendor.orders.approveTitle')}
        message={t('dash-work:vendor.orders.approveText', { code: approving?.code ?? '' })}
        confirmLabel={t('dash-work:vendor.orders.approve')}
        cancelLabel={t('dash-work:vendor.orders.keep')}
        loading={busy}
      />

      <ConfirmModal
        isOpen={Boolean(returning)}
        onClose={() => setReturning(null)}
        onConfirm={() => returning && move(returning, 'returned')}
        title={t('dash-work:vendor.orders.returnTitle')}
        message={t('dash-work:vendor.orders.returnText')}
        confirmLabel={t('dash-work:vendor.orders.next.returned')}
        cancelLabel={t('dash-work:vendor.orders.keep')}
        loading={busy}
      />

      <ConfirmModal
        isOpen={Boolean(collecting)}
        onClose={() => setCollecting(null)}
        onConfirm={() =>
          collecting &&
          change(collecting, { payment_status: 'paid' }, (client) =>
            markCashReceived(client, collecting.id)
          )
        }
        variant="primary"
        title={t('dash-work:vendor.orders.cashTitle')}
        message={
          collecting
            ? t('dash-work:vendor.orders.cashText', {
                code: collecting.code,
                amount: formatCurrency(cashDue(collecting), locale),
              })
            : ''
        }
        confirmLabel={t('dash-work:vendor.orders.cashReceived')}
        cancelLabel={t('dash-work:vendor.orders.keep')}
        loading={busy}
      />
    </div>
  );
}

function Amount({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-bold' : ''}`}>
      <dt>{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
