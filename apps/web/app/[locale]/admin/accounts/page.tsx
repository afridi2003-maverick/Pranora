'use client';

import React, { useState } from 'react';
import { formatCurrency, pickLocale, useLocale } from '@pranora/i18n';
import { ChevronDown, Clock, ShoppingBag, TrendingUp, Wallet } from '@pranora/ui';
import { AdminPager } from '@/components/AdminPager';
import { EmptyState, FilterTabs, PageHeading, StatCard } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { AccountSales } from '@/features/admin-accounts';
import { useAdminApi } from '@/hooks/useAdminApi';

type Account = {
  id: string;
  name_bn: string | null;
  name_en: string | null;
  type: string;
  sold: number;
  online: number;
  cash: number;
  fee: number;
  paid_out: number;
  /** Below zero, the clinic owes us: the commission on its cash is more than what came online. */
  balance: number;
};

interface Accounts {
  total: number;
  sold: number;
  fee: number;
  balance: number;
  receivable: number;
  accounts: Account[];
}

const PAGE_SIZE = 20;
const KINDS = ['all', 'shop', 'clinic'] as const;
/** A shop's cash sales are its own, so only its online money is shown. */
const SHOP_FIGURES = ['online', 'fee', 'paid_out'] as const;
const CLINIC_FIGURES = ['sold', 'cash', 'online', 'fee', 'paid_out'] as const;

export default function SuperAdminAccountsPage() {
  const { t, locale } = useLocale();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('all');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [data, state] = useAdminApi<Accounts | null>(
    `/api/superadmin/accounts?kind=${kind}&page=${page}&pageSize=${PAGE_SIZE}`,
    null
  );
  const text = (key: string) => t(`dash-admin:super.accounts.${key}`);
  const money = (amount: number) => formatCurrency(amount, locale);

  return (
    <>
      <PageHeading title={text('title')} text={text('subtitle')} />
      <FilterTabs
        label={text('kind')}
        value={kind}
        onChange={(value) => {
          setPage(1);
          setKind(value);
        }}
        options={KINDS.map((value) => ({ value, label: text(`kinds.${value}`) }))}
      />
      <LoadGate state={state}>
        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label={text('income')} value={money(data.sold)} icon={ShoppingBag} />
              <StatCard label={text('fee')} value={money(data.fee)} icon={TrendingUp} />
              <StatCard
                label={text('balance')}
                value={money(data.balance)}
                icon={Wallet}
                href={`/${locale}/admin/payouts`}
              />
              <StatCard label={text('receivable')} value={money(data.receivable)} icon={Clock} />
            </div>
            <p className="text-sm text-content-secondary">{text('note')}</p>
            {data.accounts.length === 0 ? (
              <EmptyState title={text('empty')} text={text('emptyText')} />
            ) : (
              <ul className="space-y-3">
                {data.accounts.map((account) => (
                  <li
                    key={account.id}
                    className="rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                      <div className="min-w-0">
                        <h2 className="break-words text-base font-semibold text-content-primary">
                          {pickLocale(account, 'name', locale) || text('unnamed')}
                        </h2>
                        <p className="text-sm text-content-secondary">
                          {t(`provider:onboarding.types.${account.type}`)}
                        </p>
                      </div>
                      <p className="sm:text-right">
                        <span className="block text-sm text-content-secondary">
                          {text(account.balance < 0 ? 'receivable' : 'balance')}
                        </span>
                        <span className="text-xl font-bold tabular-nums text-content-primary">
                          {money(Math.abs(account.balance))}
                        </span>
                      </p>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-stroke-subtle pt-3 sm:grid-cols-3 xl:grid-cols-5">
                      {(account.type === 'pet_shop' ? SHOP_FIGURES : CLINIC_FIGURES).map((key) => (
                        <div key={key}>
                          <dt className="text-sm text-content-secondary">{text(key)}</dt>
                          <dd className="text-base font-semibold tabular-nums text-content-primary">
                            {money(account[key])}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <button
                      type="button"
                      aria-expanded={openId === account.id}
                      onClick={() => setOpenId(openId === account.id ? null : account.id)}
                      className="mt-2 flex min-h-[48px] items-center gap-2 text-base font-semibold text-accent"
                    >
                      {text('details')}
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-4 w-4 ${openId === account.id ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {openId === account.id && (
                      <div className="border-t border-stroke-subtle">
                        <p className="pt-3 text-sm text-content-secondary">
                          {t(
                            `dash-admin:super.accounts.${account.balance < 0 ? 'sumOwing' : 'sum'}`,
                            {
                              online: money(account.online),
                              fee: money(account.fee),
                              paid: money(account.paid_out),
                              balance: money(Math.abs(account.balance)),
                            }
                          )}
                        </p>
                        <AccountSales accountId={account.id} showCash={account.type !== 'pet_shop'} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <AdminPager
              page={page}
              totalPages={Math.max(1, Math.ceil(data.total / PAGE_SIZE))}
              onChange={setPage}
            />
          </>
        )}
      </LoadGate>
    </>
  );
}
