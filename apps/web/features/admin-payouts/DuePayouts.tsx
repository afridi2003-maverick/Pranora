'use client';

import React, { useState } from 'react';
import { formatCurrency, pickLocale, useLocale } from '@pranora/i18n';
import { Wallet } from '@pranora/ui';
import { isDoctorAccount, type PayoutKind } from '@pranora/api';
import { EmptyState, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import type { Account, Accounts } from '../admin-accounts';
import { PagerButtons } from '../provider/PagerButtons';

const PAGE_SIZE = 20;
/** The most rows the server gives at once. */
const BATCH = 100;

interface DueList {
  /** The same sum as on the accounts page. */
  total: number;
  accounts: Account[];
}

/** Everyone who is still owed money, whether they asked for it or not. */
export function DuePayouts({ kind }: { kind: PayoutKind }) {
  const { t, locale } = useLocale();
  const { authFetch } = useSession();
  const [page, setPage] = useState(0);
  const money = (amount: number) => formatCurrency(amount, locale);

  async function loadDue(): Promise<DueList> {
    const accounts: Account[] = [];
    for (let n = 1; ; n++) {
      const url = `/api/admin/accounts?kind=${kind}&page=${n}&pageSize=${BATCH}`;
      const res = await authFetch(url);
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      const data = (await res.json()) as Accounts;
      accounts.push(...data.accounts);
      if (data.accounts.length === 0 || accounts.length >= data.total) {
        return { total: data.balance, accounts: accounts.filter(({ balance }) => balance > 0) };
      }
    }
  }

  const [{ total, accounts }, , state] = useLiveData<DueList>(loadDue, {
    empty: { total: 0, accounts: [] },
    sample: loadDue,
  });

  return (
    <LoadGate state={state}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('dash-admin:payouts.total')} value={money(total)} icon={Wallet} />
      </div>
      {accounts.length === 0 ? (
        <EmptyState title={t('dash-admin:payouts.emptyDue')} />
      ) : (
        <ul className="space-y-3">
          {accounts.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((account) => (
            <li
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1"
            >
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
                  {money(account.balance)}
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}
      <PagerButtons
        page={page}
        hasMore={accounts.length > (page + 1) * PAGE_SIZE}
        onChange={setPage}
      />
    </LoadGate>
  );
}
