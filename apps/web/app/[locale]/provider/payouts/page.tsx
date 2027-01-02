'use client';

/**
 * apps/web/app/[locale]/provider/payouts/page.tsx
 * Task: PAY-4 — Provider Earnings & Payout Management
 * Owner: Afridi | Sprint: S8
 */

import React, { useState } from 'react';
import { formatCurrency, formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  getMyBusiness,
  getProviderEarnings,
  requestProviderPayout,
  listProviderPayouts,
  type ProviderEarningsSummary,
  type ProviderPayoutItem,
} from '@pranora/api';
import type { RequestPayoutInput } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import {
  DashboardSection,
  EmptyState,
  FilterTabs,
  PageHeading,
  StatCard,
  useWorkRole,
} from '../../../../components/dashboard';
import { LoadGate } from '../../../../components/LoadGate';
import { PayoutSteps } from '../../../../components/PayoutSteps';
import { useToast } from '../../../../components/ToastProvider';
import { NoClinicNotice } from '../../../../features/provider/NoClinicNotice';
import { PagerButtons } from '../../../../features/provider/PagerButtons';
import { MIN_PAYOUT, PayoutForm } from '../../../../features/provider/PayoutForm';
import { readBusinessChoice } from '../../../../lib/businessChoice';
import { demoEarnings, requestDemoPayout } from '../../../../lib/demoAdmin';

const STATUS_CHIP: Record<string, 'pending' | 'confirmed' | 'completed' | 'neutral'> = {
  pending: 'pending',
  processing: 'confirmed',
  completed: 'completed',
};
const FILTERS = ['all', 'pending', 'processing', 'completed', 'rejected'] as const;
const PAGE_SIZE = 20;

interface PayoutData {
  /** Null when the person has no clinic or shop. */
  summary: ProviderEarningsSummary | null;
  payouts: ProviderPayoutItem[];
}

export default function ProviderPayoutsPage() {
  const { t, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  // The doctor and shop menus both open this page, each for its own business
  const kind = useWorkRole() === 'vendor' ? 'shop' : 'clinic';
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [page, setPage] = useState(0);
  const [isRequesting, setIsRequesting] = useState(false);
  const [{ summary, payouts }, , loadState] = useLiveData<PayoutData>(
    async (client) => {
      const business = await getMyBusiness(client, kind, readBusinessChoice(kind));
      if (!business) return { summary: null, payouts: [] };
      const [summary, payouts] = await Promise.all([
        getProviderEarnings(client, business.id),
        listProviderPayouts(client, business.id),
      ]);
      return {
        summary: { ...summary, providerId: business.id },
        payouts,
      };
    },
    {
      empty: { summary: null, payouts: [] },
      sample: () => demoEarnings(kind),
      deps: [kind],
    }
  );
  const matching = payouts.filter((payout) => filter === 'all' || payout.status === filter);

  async function send(request: Omit<RequestPayoutInput, 'providerId'>) {
    if (isLive) {
      await requestProviderPayout(supabase, {
        ...request,
        providerId: summary!.providerId,
      });
    } else {
      requestDemoPayout(kind, request.amount, request.method, request.accountDetails.accountNumber);
    }
    showToast({ type: 'success', message: t('dash-work:payouts.sent') });
    setIsRequesting(false);
    loadState.reload();
  }

  return (
    <>
      <PageHeading title={t('dash-work:payouts.title')} text={t('dash-work:payouts.text')} />
      <LoadGate state={loadState}>
        {!summary ? (
          <NoClinicNotice />
        ) : (
          <div className="space-y-8">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <StatCard
                  label={t('dash-work:payouts.available')}
                  value={formatCurrency(summary.availableBalance, locale)}
                />
                <StatCard
                  label={t('dash-work:payouts.gross')}
                  value={formatCurrency(summary.grossEarnings, locale)}
                />
                <StatCard
                  label={t('dash-work:payouts.fee', {
                    rate: formatNumber(Math.round(summary.commissionRate * 1000) / 10, locale),
                  })}
                  value={formatCurrency(summary.platformCommission, locale)}
                />
                <StatCard
                  label={t('dash-work:payouts.paidOut')}
                  value={formatCurrency(summary.paidOut, locale)}
                />
              </div>
              {(summary.heldEarnings ?? 0) > 0 && (
                <p className="rounded-2xl border border-stroke-subtle bg-app-card p-4 text-base text-content-primary">
                  {t('dash-work:payouts.held', {
                    amount: formatCurrency(summary.heldEarnings!, locale),
                  })}
                </p>
              )}
              {summary.pendingPayout > 0 && (
                <p className="text-base text-content-primary">
                  {t('dash-work:payouts.waiting', {
                    amount: formatCurrency(summary.pendingPayout, locale),
                  })}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => setIsRequesting(true)}
                  disabled={summary.availableBalance < MIN_PAYOUT}
                >
                  {t('dash-work:payouts.request')}
                </Button>
                {summary.availableBalance < MIN_PAYOUT && (
                  <p className="text-base text-content-secondary">
                    {t('dash-work:payouts.minimum', {
                      amount: formatCurrency(MIN_PAYOUT, locale),
                    })}
                  </p>
                )}
              </div>
            </div>

            <DashboardSection title={t('dash-work:payouts.history')}>
              <FilterTabs
                label={t('dash-work:payouts.filter')}
                value={filter}
                onChange={(value) => {
                  setPage(0);
                  setFilter(value);
                }}
                options={FILTERS.map((value) => ({
                  value,
                  label: t(`dash-work:payouts.${value === 'all' ? 'all' : `status.${value}`}`),
                }))}
              />
              {matching.length === 0 ? (
                <EmptyState title={t('dash-work:payouts.empty')} />
              ) : (
                <ul className="space-y-3">
                  {matching.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((payout) => (
                    <li key={payout.id}>
                      <Card className="space-y-4 border-stroke-subtle p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-content-primary">
                              {formatCurrency(payout.net_amount, locale)} ·{' '}
                              {t(`dash-work:payouts.methods.${payout.payout_method}`)}
                            </h3>
                            <p className="text-sm text-content-secondary break-words">
                              {[
                                formatDate(payout.created_at, locale),
                                payout.account_details?.accountNumber &&
                                  t('dash-work:payouts.account', {
                                    number: payout.account_details.accountNumber,
                                  }),
                                payout.transaction_reference &&
                                  t('dash-work:payouts.reference', {
                                    code: payout.transaction_reference,
                                  }),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                          <Chip
                            variant="status"
                            statusType={STATUS_CHIP[payout.status] ?? 'neutral'}
                            label={t(`dash-work:payouts.status.${payout.status}`)}
                            className="shrink-0"
                          />
                        </div>
                        <PayoutSteps payout={payout} />
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
              <PagerButtons
                page={page}
                hasMore={matching.length > (page + 1) * PAGE_SIZE}
                onChange={setPage}
              />
            </DashboardSection>
          </div>
        )}
      </LoadGate>
      {isRequesting && summary && (
        <PayoutForm
          available={summary.availableBalance}
          onSend={send}
          onClose={() => setIsRequesting(false)}
        />
      )}
    </>
  );
}
