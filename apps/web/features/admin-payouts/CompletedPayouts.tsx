'use client';

import React, { useState } from 'react';
import { formatCurrency, formatDate, useLocale } from '@pranora/i18n';
import {
  listAdminPayoutQueue,
  toPage,
  type Page,
  type PayoutKind,
  type ProviderPayoutItem,
} from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { PayoutSteps } from '../../components/PayoutSteps';
import { useLiveData } from '../../hooks/useLiveData';
import { useStepBack } from '../../hooks/useStepBack';
import { demoState } from '../../lib/demoAdmin';
import { PagerButtons } from '../provider/PagerButtons';

const PAGE_SIZE = 20;

/** The money that was sent, newest first. */
export function CompletedPayouts({ kind }: { kind: PayoutKind }) {
  const { t, locale } = useLocale();
  const [page, setPage] = useState(0);
  const [{ items, hasMore }, , state] = useLiveData<Page<ProviderPayoutItem>>(
    async (client) =>
      // One more than a page, to know whether another follows
      toPage(
        await listAdminPayoutQueue(client, {
          status: 'completed',
          kind,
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
            .payouts.filter(
              (row) =>
                row.status === 'completed' &&
                (kind === 'all' || row.provider_id === `demo-${kind}-1`)
            )
            .slice(page * PAGE_SIZE),
          PAGE_SIZE
        ),
      deps: [page],
    }
  );
  useStepBack(state.status, items.length, page, setPage);

  return (
    <LoadGate state={state}>
      {items.length === 0 ? (
        <EmptyState title={t('dash-admin:payouts.emptyCompleted')} />
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="space-y-3 rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0">
                  <h2 className="break-words text-base font-semibold text-content-primary">
                    {item.provider_name}
                  </h2>
                  <p className="break-words text-sm text-content-secondary">
                    {[
                      t(`common:payMethod.${item.payout_method}`),
                      item.account_details?.accountNumber,
                      item.account_details?.bankName,
                      formatDate(item.processed_at ?? item.created_at, locale),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {item.notes && (
                    <p className="break-words text-sm text-content-secondary">{item.notes}</p>
                  )}
                </div>
                <div className="min-w-0 sm:text-right">
                  <p className="text-xl font-bold tabular-nums text-content-primary">
                    {formatCurrency(item.net_amount, locale)}
                  </p>
                  {item.transaction_reference && (
                    <p className="break-all text-sm text-content-secondary">
                      {t('dash-admin:payouts.reference', { code: item.transaction_reference })}
                    </p>
                  )}
                </div>
              </div>
              <div className="border-t border-stroke-subtle pt-4">
                <PayoutSteps payout={item} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
    </LoadGate>
  );
}
