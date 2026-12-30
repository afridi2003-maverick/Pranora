import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from '../../features/theme/primitives';
import {
  getMyBusiness,
  getProviderEarnings,
  listProviderPayouts,
  requestProviderPayout,
  type ProviderEarningsSummary,
  type ProviderPayoutItem,
} from '@pranora/api';
import { formatCurrency, formatDate, formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import { requestPayoutSchema } from '@pranora/validation';
import { BusinessPicker } from '../../components/BusinessPicker';
import { EmptyCard, RecordCard, StatGrid } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { Pager } from '../../components/Pager';
import { AppSection } from '../../components/ui';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Choices, Dialog, Notice, Page, StatusTag, Txt } from '../../features/payments/kit';
import { NoClinicNotice } from '../../features/provider';
import { useLiveData } from '../../hooks/useLiveData';
import { readBusinessChoice, type BusinessKind } from '../../lib/businessChoice';

const MIN_AMOUNT = 500;
const PAGE_SIZE = 20;
const FILTERS = ['all', 'pending', 'processing', 'completed', 'rejected'] as const;
const METHODS = ['bkash', 'nagad', 'bank_transfer'] as const;
type Method = (typeof METHODS)[number];

interface PayoutData {
  summary: ProviderEarningsSummary | null;
  payouts: ProviderPayoutItem[];
}
const NO_DATA: PayoutData = { summary: null, payouts: [] };

const EMPTY = { amount: '', accountNumber: '', bankName: '', branchName: '', notes: '' };

/** What a clinic or, with `?kind=shop`, a shop earned online, and its withdrawals. */
export default function ProviderPayoutsScreen() {
  const kind = useLocalSearchParams().kind === 'shop' ? 'shop' : 'clinic';
  return (
    <BusinessPicker kind={kind}>
      <Payouts kind={kind} />
    </BusinessPicker>
  );
}

function Payouts({ kind }: { kind: BusinessKind }) {
  const { t, locale } = useLocale();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-work:payouts.${key}`, params);
  const [{ summary, payouts }, state] = useLiveData<PayoutData>(
    async (client) => {
      const business = await getMyBusiness(client, kind, await readBusinessChoice(kind));
      if (!business) return NO_DATA;
      const [earnings, list] = await Promise.all([
        getProviderEarnings(client, business.id),
        listProviderPayouts(client, business.id),
      ]);
      return { summary: { ...earnings, providerId: business.id }, payouts: list };
    },
    { empty: NO_DATA, sample: NO_DATA }
  );
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [page, setPage] = useState(0);
  const matching = payouts.filter((payout) => filter === 'all' || payout.status === filter);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<Method>('bkash');
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const field = (name: keyof typeof EMPTY) => ({
    value: form[name],
    onChangeText: (value: string) => {
      setForm((prev) => ({ ...prev, [name]: value }));
      setFormError(null);
    },
  });

  const money = (value: number) => formatCurrency(value, locale);

  const submit = async () => {
    if (!summary) return;
    const isBank = method === 'bank_transfer';
    const request = requestPayoutSchema.safeParse({
      providerId: summary.providerId,
      amount: Number(toAsciiDigits(form.amount.trim())),
      method,
      accountDetails: {
        accountNumber: toAsciiDigits(form.accountNumber.trim()),
        bankName: isBank ? form.bankName.trim() : undefined,
        branchName: isBank ? form.branchName.trim() || undefined : undefined,
      },
      notes: form.notes.trim() || undefined,
    });
    if (!request.success || request.data.amount > summary.availableBalance) {
      const badAmount =
        request.success || request.error.issues.some((issue) => issue.path[0] === 'amount');
      setFormError(
        badAmount
          ? t('dash-work:payouts.badAmount', {
              min: money(MIN_AMOUNT),
              max: money(summary.availableBalance),
            })
          : t('dash-work:payouts.needAccount')
      );
      return;
    }
    if (isBank && !form.bankName.trim()) {
      setFormError(t('dash-work:payouts.needBank'));
      return;
    }

    setSubmitting(true);
    // The database checks the balance again
    const { error } = await state.save(
      async (client) => void (await requestProviderPayout(client, request.data))
    );
    setSubmitting(false);
    if (error) {
      setFormError(error);
      return;
    }
    setForm(EMPTY);
    setOpen(false);
    setNotice(t('dash-work:payouts.sent'));
  };

  return (
    <Page title={text('title')} subtitle={text('text')}>
      <Notice text={notice} />
      <LoadGate state={state}>
        {!summary ? (
          <NoClinicNotice />
        ) : (
          <>
            <StatGrid
              stats={[
                {
                  key: 'available',
                  icon: 'wallet',
                  wide: true,
                  label: text('available'),
                  value: money(summary.availableBalance),
                },
                { key: 'gross', label: text('gross'), value: money(summary.grossEarnings) },
                { key: 'paidOut', label: text('paidOut'), value: money(summary.paidOut) },
                {
                  key: 'fee',
                  wide: true,
                  label: text('fee', {
                    rate: formatNumber(Math.round(summary.commissionRate * 1000) / 10, locale),
                  }),
                  value: money(summary.platformCommission),
                },
              ]}
            />
            <Btn
              label={text('request')}
              disabled={summary.availableBalance < MIN_AMOUNT}
              onPress={() => {
                setNotice(null);
                setOpen(true);
              }}
            />
            {summary.availableBalance < MIN_AMOUNT && (
              <Txt size={15} tone="textSecondary">
                {text('minimum', { amount: money(MIN_AMOUNT) })}
              </Txt>
            )}

            <AppSection title={text('history')}>
              <Choices
                value={filter}
                onChange={(value) => {
                  setPage(0);
                  setFilter(value);
                }}
                options={FILTERS.map((id) => ({
                  id,
                  label: text(id === 'all' ? 'all' : `status.${id}`),
                }))}
              />
              {matching.length === 0 && <EmptyCard title={text('empty')} />}
              {matching.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((payout) => (
                <RecordCard
                  key={payout.id}
                  title={`${money(payout.net_amount)} · ${text(`methods.${payout.payout_method}`)}`}
                  chip={
                    <StatusTag status={payout.status} label={text(`status.${payout.status}`)} />
                  }
                >
                  <Txt tone="textSecondary">
                    {[
                      formatDate(payout.created_at, locale),
                      payout.account_details?.accountNumber &&
                        text('account', { number: payout.account_details.accountNumber }),
                      payout.transaction_reference &&
                        text('reference', { code: payout.transaction_reference }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Txt>
                </RecordCard>
              ))}
              <Pager
                page={page}
                hasMore={matching.length > (page + 1) * PAGE_SIZE}
                onChange={setPage}
              />
            </AppSection>
          </>
        )}
      </LoadGate>

      {open && (
        <Dialog title={text('request')} onClose={() => setOpen(false)}>
          <AuthField label={text('amount')} keyboardType="numeric" {...field('amount')} />
          <Txt bold>{text('method')}</Txt>
          <Choices
            options={METHODS.map((id) => ({ id, label: text(`methods.${id}`) }))}
            value={method}
            onChange={setMethod}
          />
          <AuthField
            label={text(method === 'bank_transfer' ? 'bankAccount' : 'wallet')}
            keyboardType="number-pad"
            placeholder={method === 'bank_transfer' ? '1234567890' : '017XXXXXXXX'}
            {...field('accountNumber')}
          />
          {method === 'bank_transfer' && (
            <>
              <AuthField label={text('bankName')} {...field('bankName')} />
              <AuthField label={text('branch')} {...field('branchName')} />
            </>
          )}
          <AuthField label={text('note')} {...field('notes')} />
          {formError && (
            <Txt size={13} tone="dangerText">
              {formError}
            </Txt>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn
              flex
              kind="secondary"
              label={t('dash-work:common.cancel')}
              onPress={() => setOpen(false)}
            />
            <Btn
              flex
              disabled={submitting}
              label={text(submitting ? 'sending' : 'send')}
              onPress={submit}
            />
          </View>
        </Dialog>
      )}
    </Page>
  );
}
