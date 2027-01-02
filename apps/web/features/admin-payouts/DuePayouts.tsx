'use client';

import React, { useState } from 'react';
import { formatCurrency, formatDate, pickLocale, useLocale } from '@pranora/i18n';
import { Button, Modal, Wallet } from '@pranora/ui';
import { isDoctorAccount, listAdminPayoutQueue, type PayoutKind, type ProviderPayoutItem } from '@pranora/api';
import { EmptyState, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { demoState, updateDemoRow } from '../../lib/demoAdmin';
import type { Account, Accounts } from '../admin-accounts';
import { PagerButtons } from '../provider/PagerButtons';
import { PayoutForm, type PayoutAction } from './PayoutForm';

const PAGE_SIZE = 20;
/** The most rows the server gives at once. */
const BATCH = 100;

interface DueList {
  /** The same sum as on the accounts page. */
  total: number;
  rows: Array<{ account: Account; requests: ProviderPayoutItem[] }>;
}

const isDue = (row: ProviderPayoutItem) => row.status === 'pending' || row.status === 'processing';

/** Everyone who is still owed money, with the requests that say where to send it. */
export function DuePayouts({ kind }: { kind: PayoutKind }) {
  const { t, locale } = useLocale();
  const { authFetch, isLive } = useSession();
  const { showToast } = useToast();
  const [selectedItem, setSelectedItem] = useState<ProviderPayoutItem | null>(null);
  const [processing, setProcessing] = useState(false);
  const [page, setPage] = useState(0);
  const money = (amount: number) => formatCurrency(amount, locale);

  async function loadAccounts(): Promise<{ total: number; accounts: Account[] }> {
    const accounts: Account[] = [];
    for (let n = 1; ; n++) {
      const url = `/api/admin/accounts?kind=${kind}&page=${n}&pageSize=${BATCH}`;
      const res = await authFetch(url);
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      const data = (await res.json()) as Accounts;
      accounts.push(...data.accounts);
      if (data.accounts.length === 0 || accounts.length >= data.total) {
        return { total: data.balance, accounts };
      }
    }
  }

  async function loadDue(requests: ProviderPayoutItem[]): Promise<DueList> {
    const { total, accounts } = await loadAccounts();
    return {
      total,
      // A request stays in the list when nothing is owed any more, so that it can be rejected
      rows: accounts
        .map((account) => ({
          account,
          requests: requests.filter((request) => request.provider_id === account.id),
        }))
        .filter(({ account, requests: asked }) => account.balance > 0 || asked.length > 0),
    };
  }

  const [{ total, rows }, , loadState] = useLiveData<DueList>(
    async (client) => {
      const requests: ProviderPayoutItem[] = [];
      for (;;) {
        const batch = await listAdminPayoutQueue(client, {
          status: 'due',
          kind,
          limit: BATCH,
          offset: requests.length,
        });
        requests.push(...batch);
        if (batch.length < BATCH) break;
      }
      return loadDue(requests);
    },
    {
      empty: { total: 0, rows: [] },
      sample: () => loadDue(demoState().payouts.filter(isDue)),
    }
  );
  const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  useStepBack(loadState.status, visible.length, page, setPage);

  const handleAction = async (action: PayoutAction, reference: string, adminNote: string) => {
    if (!selectedItem) return;
    setProcessing(true);
    try {
      let email: string | null = null;
      if (isLive) {
        const res = await authFetch('/api/admin/payouts', {
          method: 'POST',
          body: JSON.stringify({
            payoutId: selectedItem.id,
            action,
            reference: reference || undefined,
            notes: adminNote || undefined,
          }),
        });
        // 409: another admin was faster, so the list on the screen is old
        if (res.status === 409) {
          setSelectedItem(null);
          loadState.reload();
          showToast({ type: 'warning', message: t('dash-admin:payouts.changed') });
          return;
        }
        if (res.status === 422) {
          showToast({ type: 'warning', message: t('dash-admin:payouts.tooMuch') });
          return;
        }
        if (!res.ok) throw new Error(`payout answered ${res.status}`);
        ({ email } = await res.json());
      } else {
        updateDemoRow(demoState().payouts, selectedItem.id, {
          status: action,
          transaction_reference: reference || selectedItem.transaction_reference,
          processed_at: new Date().toISOString(),
          notes: adminNote || selectedItem.notes,
        });
      }
      loadState.reload();
      setSelectedItem(null);

      const result =
        action === 'rejected'
          ? 'rejected'
          : email === 'sent'
            ? 'doneEmailed'
            : isLive
              ? 'doneNotEmailed'
              : 'done';
      showToast({
        type: result === 'doneNotEmailed' ? 'warning' : 'success',
        message: t(`dash-admin:payouts.${result}`),
      });
    } catch {
      showToast({ type: 'warning', message: t('dash-admin:payouts.failed') });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
      <LoadGate state={loadState}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={t('dash-admin:payouts.total')} value={money(total)} icon={Wallet} />
        </div>
        {rows.length === 0 ? (
          <EmptyState title={t('dash-admin:payouts.emptyDue')} />
        ) : (
          <ul className="space-y-3">
            {visible.map(({ account, requests }) => (
              <li
                key={account.id}
                className="rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1"
              >
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                  <div className="min-w-0">
                    <h2 className="break-words text-base font-semibold text-content-primary">
                      {pickLocale(account, 'name', locale) || t('dash-admin:super.accounts.unnamed')}
                    </h2>
                    <p className="text-sm text-content-secondary">
                      {t(
                        isDoctorAccount(account.type)
                          ? 'dash-core:roles.doctor'
                          : `provider:onboarding.types.${account.type}`
                      )}
                    </p>
                  </div>
                  <p className="sm:text-right">
                    <span className="block text-sm text-content-secondary">
                      {t('dash-admin:super.accounts.balance')}
                    </span>
                    <span className="text-xl font-bold tabular-nums text-content-primary">
                      {money(Math.max(0, account.balance))}
                    </span>
                  </p>
                </div>
                {requests.length === 0 ? (
                  <p className="mt-3 border-t border-stroke-subtle pt-3 text-sm text-content-secondary">
                    {t('dash-admin:payouts.notAsked')}
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-stroke-subtle border-t border-stroke-subtle">
                    {requests.map((request) => (
                      <li
                        key={request.id}
                        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-3 [&:not(:last-child)]:pb-3"
                      >
                        <div className="min-w-0">
                          <p className="text-base text-content-primary">
                            {t('dash-admin:payouts.asked', { amount: money(request.net_amount) })}
                          </p>
                          <p className="break-words text-sm text-content-secondary">
                            {[
                              t(`common:payMethod.${request.payout_method}`),
                              request.account_details?.accountNumber,
                              request.account_details?.bankName,
                              request.account_details?.branchName,
                              formatDate(request.created_at, locale),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {request.notes && (
                            <p className="break-words text-sm text-content-secondary">
                              {request.notes}
                            </p>
                          )}
                        </div>
                        <Button variant="secondary" onClick={() => setSelectedItem(request)}>
                          {t('dash-admin:payouts.record')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        <PagerButtons
          page={page}
          hasMore={rows.length > (page + 1) * PAGE_SIZE}
          onChange={setPage}
        />
      </LoadGate>

      {selectedItem && (
        <Modal
          isOpen
          onClose={() => !processing && setSelectedItem(null)}
          title={t('dash-admin:payouts.record')}
        >
          <div className="space-y-4">
            <div className="space-y-1 rounded-xl bg-app-elevated p-3 text-sm text-content-primary">
              <p className="font-semibold">{selectedItem.provider_name}</p>
              <p className="text-xl font-bold tabular-nums">{money(selectedItem.net_amount)}</p>
              <p className="break-words">
                {[
                  t(`common:payMethod.${selectedItem.payout_method}`),
                  selectedItem.account_details?.accountNumber,
                  selectedItem.account_details?.bankName,
                  selectedItem.account_details?.branchName,
                ]
                  .filter(Boolean)
                  .join(' · ')}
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
