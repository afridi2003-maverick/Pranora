'use client';

import React, { useState } from 'react';
import { formatCurrency, formatDate, useLocale } from '@pranora/i18n';
import { Button, Modal } from '@pranora/ui';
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
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { demoState, updateDemoRow } from '../../lib/demoAdmin';
import { PagerButtons } from '../provider/PagerButtons';
import { PayoutForm, type PayoutAction } from './PayoutForm';

const PAGE_SIZE = 20;
const TITLES = { processing: 'accept', completed: 'record', rejected: 'reject' } as const;

const isOpen = (row: ProviderPayoutItem) => row.status === 'pending' || row.status === 'processing';

/** The requests of doctors and shop owners: first accepted, then marked once the money was sent. */
export function WithdrawRequests({ kind }: { kind: PayoutKind }) {
  const { t, locale } = useLocale();
  const { authFetch, isLive } = useSession();
  const { showToast } = useToast();
  const [selected, setSelected] = useState<{ item: ProviderPayoutItem; action: PayoutAction } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [page, setPage] = useState(0);
  const money = (amount: number) => formatCurrency(amount, locale);

  const [{ items, hasMore }, , state] = useLiveData<Page<ProviderPayoutItem>>(
    async (client) =>
      // One more than a page, to know whether another follows
      toPage(
        await listAdminPayoutQueue(client, {
          status: 'due',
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
              (row) => isOpen(row) && (kind === 'all' || row.provider_id === `demo-${kind}-1`)
            )
            .slice(page * PAGE_SIZE),
          PAGE_SIZE
        ),
      deps: [page],
    }
  );
  useStepBack(state.status, items.length, page, setPage);

  const sendTo = (item: ProviderPayoutItem) =>
    [
      t(`common:payMethod.${item.payout_method}`),
      item.account_details?.accountNumber,
      item.account_details?.bankName,
      item.account_details?.branchName,
    ].filter(Boolean);

  async function save(reference: string, note: string) {
    if (!selected) return;
    const { item, action } = selected;
    const warn = (key: string) =>
      showToast({ type: 'warning', message: t(`dash-admin:payouts.${key}`) });
    setIsSaving(true);
    try {
      let email: string | null = null;
      if (isLive) {
        const res = await authFetch('/api/admin/payouts', {
          method: 'POST',
          body: JSON.stringify({
            payoutId: item.id,
            action,
            reference: reference || undefined,
            notes: note || undefined,
          }),
        });
        // 409: another admin was faster, so the list on the screen is old
        if (res.status === 409) {
          setSelected(null);
          state.reload();
          return warn('changed');
        }
        if (res.status === 422) return warn('tooMuch');
        if (!res.ok) throw new Error(`payout answered ${res.status}`);
        ({ email } = await res.json());
      } else {
        updateDemoRow(demoState().payouts, item.id, {
          status: action,
          transaction_reference: reference || item.transaction_reference,
          updated_at: new Date().toISOString(),
          processed_at: action === 'processing' ? null : new Date().toISOString(),
          notes: note || item.notes,
        });
      }
      setSelected(null);
      state.reload();
      if (action === 'rejected') {
        showToast({ type: 'success', message: t('dash-admin:payouts.rejected') });
        return;
      }
      const done = action === 'processing' ? 'accepted' : 'done';
      if (!isLive) showToast({ type: 'success', message: t(`dash-admin:payouts.${done}`) });
      else if (email === 'sent') {
        showToast({ type: 'success', message: t(`dash-admin:payouts.${done}Emailed`) });
      } else warn(`${done}NotEmailed`);
    } catch {
      warn('failed');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <LoadGate state={state}>
        {items.length === 0 ? (
          <EmptyState title={t('dash-admin:payouts.emptyRequests')} />
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const isAccepted = item.status === 'processing';
              return (
                <li
                  key={item.id}
                  className="rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1"
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0">
                      <h2 className="break-words text-base font-semibold text-content-primary">
                        {item.provider_name}
                      </h2>
                      <p className="break-words text-sm text-content-secondary">
                        {[...sendTo(item), formatDate(item.created_at, locale)].join(' · ')}
                      </p>
                      {item.notes && (
                        <p className="break-words text-sm text-content-secondary">{item.notes}</p>
                      )}
                    </div>
                    <p className="text-xl font-bold tabular-nums text-content-primary">
                      {money(item.net_amount)}
                    </p>
                  </div>
                  <div className="mt-3 space-y-4 border-t border-stroke-subtle pt-4">
                    <PayoutSteps payout={item} />
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="ghost"
                        onClick={() => setSelected({ item, action: 'rejected' })}
                      >
                        {t('dash-admin:payouts.reject')}
                      </Button>
                      <Button
                        onClick={() =>
                          setSelected({ item, action: isAccepted ? 'completed' : 'processing' })
                        }
                      >
                        {t(`dash-admin:payouts.${isAccepted ? 'record' : 'accept'}`)}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      {selected && (
        <Modal
          isOpen
          onClose={() => !isSaving && setSelected(null)}
          title={t(`dash-admin:payouts.${TITLES[selected.action]}`)}
        >
          <div className="space-y-4">
            <div className="space-y-1 rounded-xl bg-app-elevated p-3 text-sm text-content-primary">
              <p className="font-semibold">{selected.item.provider_name}</p>
              <p className="text-xl font-bold tabular-nums">{money(selected.item.net_amount)}</p>
              <p className="break-words">{sendTo(selected.item).join(' · ')}</p>
            </div>
            <PayoutForm
              key={`${selected.item.id}-${selected.action}`}
              action={selected.action}
              isSaving={isSaving}
              onCancel={() => setSelected(null)}
              onSave={save}
            />
          </div>
        </Modal>
      )}
    </>
  );
}
