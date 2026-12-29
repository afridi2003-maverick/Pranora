'use client';

import React, { useState } from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Chip, Package } from '@pranora/ui';
import { needsAdvance } from '@pranora/api';
import { OrderStatusSchema, type OrderStatus } from '@pranora/validation';
import {
  EmptyState,
  FilterTabs,
  IconTile,
  PageHeading,
  RecordCard,
} from '@/components/dashboard';
import { AdminPager } from '@/components/AdminPager';
import { LoadGate } from '@/components/LoadGate';
import { ORDER_CHIP } from '@/features/dashboard-vendor/orderChip';
import { useAdminApi } from '@/hooks/useAdminApi';
import type { AdminOrder } from '@/lib/adminOrders';
import { formatDateTime } from '@/lib/booking';

const PAGE_SIZE = 15;

export default function AdminOrdersPage() {
  const { t, locale, isBangla } = useLocale();
  const [status, setStatus] = useState<OrderStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const filter = status === 'all' ? '' : `&status=${status}`;
  const [{ items, total }, state] = useAdminApi<{ items: AdminOrder[]; total: number }>(
    `/api/admin/orders?page=${page}&pageSize=${PAGE_SIZE}${filter}`,
    { items: [], total: 0 }
  );

  const nameOf = (entry: AdminOrder['shop']) =>
    (isBangla ? entry?.name_bn : entry?.name_en) || entry?.name_en || entry?.name_bn;
  const paymentText = (order: AdminOrder) =>
    needsAdvance(order)
      ? t('services:shop.advance.waitingTitle')
      : `${t(`dash-work:vendor.orders.${order.payment_method === 'cash' ? 'cash' : 'online'}`)} · ${t(
          `dash-work:vendor.payment.${order.payment_status}`
        )}`;

  return (
    <>
      <PageHeading title={t('dash-admin:nav.orders')} text={t('dash-admin:orders.text')} />
      <FilterTabs
        label={t('dash-work:vendor.orders.filter')}
        value={status}
        onChange={(value) => {
          setPage(1);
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
      <LoadGate state={state}>
        {items.length === 0 ? (
          <EmptyState title={t('dash-work:vendor.orders.empty')} />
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
                      statusType={ORDER_CHIP[order.status]}
                      label={t(`dash-work:vendor.status.${order.status}`)}
                      className="shrink-0"
                    />
                  }
                  actions={
                    <p className="text-xl font-bold tabular-nums text-content-primary">
                      {formatCurrency(order.total, locale)}
                    </p>
                  }
                >
                  <p className="break-words text-base text-content-primary">{nameOf(order.shop)}</p>
                  <p className="break-words text-sm text-content-secondary">
                    {order.items
                      .map(
                        ({ product, quantity }) =>
                          `${nameOf(product) ?? t('dash-work:vendor.orders.product')} × ${formatNumber(quantity, locale)}`
                      )
                      .join(', ')}
                  </p>
                  <p className="text-sm text-content-secondary">
                    {formatDateTime(order.created_at, isBangla)} · {paymentText(order)}
                  </p>
                </RecordCard>
              </li>
            ))}
          </ul>
        )}
        <AdminPager
          page={page}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onChange={setPage}
        />
      </LoadGate>
    </>
  );
}
