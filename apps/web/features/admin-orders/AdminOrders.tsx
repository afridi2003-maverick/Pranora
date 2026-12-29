'use client';

import React, { useState } from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Chip, Package } from '@pranora/ui';
import {
  ADMIN_ORDER_VIEWS,
  awaitsApproval,
  listAdminOrders,
  needsAdvance,
  type AdminOrder,
  type AdminOrderView,
  type Page,
} from '@pranora/api';
import { EmptyState, FilterTabs, IconTile, PageHeading, RecordCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { formatDateTime } from '../../lib/booking';
import { demoAdminOrders } from '../../lib/demoAdmin';
import { PagerButtons } from '../provider/PagerButtons';

const CHIP = {
  placed: 'pending',
  confirmed: 'confirmed',
  shipped: 'confirmed',
  delivered: 'completed',
  cancelled: 'neutral',
  returned: 'neutral',
} as const;

/** What has arrived so far, whether it was the advance or the full price. */
const received = (order: AdminOrder) =>
  order.payment_status === 'paid'
    ? Number(order.total)
    : order.advance_paid_at
      ? Number(order.advance_amount ?? 0)
      : 0;

/** Every shop order, for an admin to look at. The shop approves its own orders. */
export function AdminOrders() {
  const { t, locale, isBangla } = useLocale();
  const { authFetch } = useSession();
  const { showToast } = useToast();
  const [view, setView] = useState<AdminOrderView>('waiting');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);

  const [{ items, hasMore }, , loadState] = useLiveData<Page<AdminOrder>>(
    (client) => listAdminOrders(client, { view, page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => demoAdminOrders(view, page),
      deps: [view, page],
    }
  );
  useStepBack(loadState.status, items.length, page, setPage);

  async function resendReceipt(order: AdminOrder) {
    setBusy(true);
    try {
      const res = await authFetch('/api/admin/orders', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.id }),
      });
      if (!res.ok) {
        const problem = res.status === 409 ? 'changed' : 'failed';
        showToast({ type: 'warning', message: t(`dash-admin:orders.${problem}`) });
        return;
      }
      const { email } = (await res.json()) as { email: string };
      showToast({
        type: email === 'sent' ? 'success' : 'warning',
        message: t(`dash-work:vendor.orders.email.${email}`),
      });
    } catch {
      showToast({ type: 'warning', message: t('dash-admin:orders.failed') });
    } finally {
      setBusy(false);
      loadState.reload();
    }
  }

  const nameOf = (names?: { name_bn?: string | null; name_en?: string | null } | null) =>
    (isBangla ? names?.name_bn || names?.name_en : names?.name_en || names?.name_bn) ?? '';

  return (
    <>
      <PageHeading title={t('dash-admin:orders.title')} text={t('dash-admin:orders.text')} />
      <FilterTabs
        label={t('dash-admin:orders.filter')}
        value={view}
        onChange={(value) => {
          setPage(0);
          setView(value);
        }}
        options={ADMIN_ORDER_VIEWS.map((value) => ({
          value,
          label: t(`dash-admin:orders.views.${value}`),
        }))}
      />

      <LoadGate state={loadState}>
        {items.length === 0 ? (
          <EmptyState title={t('dash-admin:orders.empty')} />
        ) : (
          <ul className="space-y-3">
            {items.map((order) => {
              const waits = awaitsApproval(order);
              const isApproved = !['placed', 'cancelled'].includes(order.status);
              return (
                <li key={order.id}>
                  <RecordCard
                    lead={<IconTile Icon={Package} tone={waits ? 'warning' : 'default'} />}
                    title={order.code}
                    chip={
                      <Chip
                        variant="status"
                        statusType={CHIP[order.status]}
                        label={
                          waits
                            ? t('dash-admin:orders.views.waiting')
                            : needsAdvance(order)
                              ? t('dash-admin:orders.views.unpaid')
                              : t(`dash-work:vendor.status.${order.status}`)
                        }
                        className="shrink-0"
                      />
                    }
                    actions={
                      isApproved ? (
                        <Button variant="secondary" disabled={busy} onClick={() => resendReceipt(order)}>
                          {t('dash-admin:orders.resend')}
                        </Button>
                      ) : null
                    }
                  >
                    <p className="text-sm text-content-secondary">
                      {formatDateTime(order.created_at, isBangla)} · {t('dash-admin:orders.shop')}:{' '}
                      {nameOf(order.shop)}
                    </p>
                    <ul className="text-base text-content-primary">
                      {(order.items ?? []).map((item) => (
                        <li key={item.id} className="break-words">
                          {nameOf(item.product)} × {formatNumber(item.quantity, locale)}
                        </li>
                      ))}
                    </ul>
                    <p className="break-words text-sm text-content-secondary">
                      {order.shipping_address} · <a href={`tel:${order.phone}`}>{order.phone}</a>
                      {order.guest_email &&
                        ` · ${t('dash-admin:orders.guest')}: ${order.guest_email}`}
                    </p>
                    <p className="text-base font-semibold text-content-primary">
                      {t('dash-work:vendor.orders.total')} {formatCurrency(Number(order.total), locale)} ·{' '}
                      {t('dash-admin:orders.received')} {formatCurrency(received(order), locale)} ·{' '}
                      {t('dash-admin:orders.due')}{' '}
                      {formatCurrency(Number(order.total) - received(order), locale)}
                    </p>
                    {isApproved && (
                      <p className="text-sm text-content-secondary">
                        {t(`dash-admin:orders.${order.receipt_sent_at ? 'receiptSent' : 'receiptMissing'}`)}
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
    </>
  );
}
