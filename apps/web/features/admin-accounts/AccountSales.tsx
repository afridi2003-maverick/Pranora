'use client';

import React, { useState } from 'react';
import { formatCurrency, formatDate, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import { AdminPager } from '@/components/AdminPager';
import { LoadGate } from '@/components/LoadGate';
import { useAdminApi } from '@/hooks/useAdminApi';

export interface Sale {
  id: string;
  kind: 'order' | 'booking' | 'consultation';
  code: string | null;
  customer: string | null;
  happened_at: string;
  service_bn: string | null;
  service_en: string | null;
  items: Array<{
    name_bn: string | null;
    name_en: string | null;
    quantity: number;
    unit_price: number;
  }>;
  delivery_fee: number | null;
  order_total: number | null;
  amount: number;
  online: number;
  cash: number;
  fee: number;
}

const PAGE_SIZE = 10;

/** The orders and appointments that make up one account's total. Loaded only when it is opened. */
export function AccountSales({ accountId, showCash }: { accountId: string; showCash: boolean }) {
  const { t, locale } = useLocale();
  const [page, setPage] = useState(1);
  const [{ sales, total }, state] = useAdminApi<{ sales: Sale[]; total: number }>(
    `/api/superadmin/accounts/${accountId}?page=${page}&pageSize=${PAGE_SIZE}`,
    { sales: [], total: 0 }
  );
  const text = (key: string) => t(`dash-admin:super.accounts.${key}`);
  const money = (amount: number) => formatCurrency(amount, locale);

  return (
    <LoadGate state={state}>
      {sales.length === 0 ? (
        <p className="py-3 text-base text-content-secondary">{text('noSales')}</p>
      ) : (
        <>
          <ul className="divide-y divide-stroke-subtle">
            {sales.map((sale) => (
              <li key={sale.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
                  <div className="min-w-0">
                    <h3 className="break-words text-base font-semibold text-content-primary">
                      {text(`saleKinds.${sale.kind}`)}
                      {sale.code && <span className="font-mono text-sm"> {sale.code}</span>}
                    </h3>
                    <p className="text-sm text-content-secondary">
                      {sale.customer || text('guest')}, {formatDate(sale.happened_at, locale)}
                    </p>
                  </div>
                  <p className="text-lg font-bold tabular-nums text-content-primary">
                    {money(sale.amount)}
                  </p>
                </div>
                {sale.kind === 'booking' && sale.service_en && (
                  <p className="text-sm text-content-primary">
                    {pickLocale({ ...sale }, 'service', locale)}
                  </p>
                )}
                {sale.kind === 'order' && (
                  <ul className="space-y-1 text-sm text-content-primary">
                    {sale.items.map((item, index) => (
                      <li key={index} className="flex justify-between gap-4">
                        <span className="min-w-0 break-words">
                          {pickLocale(item, 'name', locale)} × {formatNumber(item.quantity, locale)}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {money(item.unit_price * item.quantity)}
                        </span>
                      </li>
                    ))}
                    {!!sale.delivery_fee && (
                      <li className="flex justify-between gap-4 text-content-secondary">
                        <span>{text('delivery')}</span>
                        <span className="shrink-0 tabular-nums">{money(sale.delivery_fee)}</span>
                      </li>
                    )}
                  </ul>
                )}
                {/* The rest of the order was paid to the shop in cash */}
                {sale.order_total !== null && sale.order_total > sale.amount && (
                  <p className="text-sm text-content-secondary">
                    {t('dash-admin:super.accounts.partOnline', {
                      total: money(sale.order_total),
                      online: money(sale.online),
                    })}
                  </p>
                )}
                <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  {(showCash ? (['cash', 'online', 'fee'] as const) : (['online', 'fee'] as const)).map((key) => (
                    <div key={key} className="flex gap-2">
                      <dt className="text-content-secondary">{text(key)}</dt>
                      <dd className="font-semibold tabular-nums text-content-primary">
                        {money(sale[key])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          {total > PAGE_SIZE && (
            <AdminPager
              page={page}
              totalPages={Math.ceil(total / PAGE_SIZE)}
              onChange={setPage}
            />
          )}
        </>
      )}
    </LoadGate>
  );
}
