import React, { useState } from 'react';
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
import { LoadGate } from '../../components/LoadGate';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Card, Choices, Dialog, Notice, Page, Row, StatusTag, Txt } from '../../features/payments/kit';
import { NoClinicNotice } from '../../features/provider';
import { useLiveData } from '../../hooks/useLiveData';

const MIN_AMOUNT = 500;
const METHODS = [
  { id: 'bkash', label: 'bKash' },
  { id: 'nagad', label: 'Nagad' },
  { id: 'bank_transfer', label: 'Bank' },
] as const;
type Method = (typeof METHODS)[number]['id'];

interface PayoutData {
  summary: ProviderEarningsSummary | null;
  payouts: ProviderPayoutItem[];
}
const NO_DATA: PayoutData = { summary: null, payouts: [] };

const EMPTY = { amount: '', accountNumber: '', bankName: '', branchName: '', notes: '' };

export default function ProviderPayoutsScreen() {
  const { t, isBangla, locale } = useLocale();
  const [{ summary, payouts }, state] = useLiveData<PayoutData>(
    async (client) => {
      const business = await getMyBusiness(client, 'clinic');
      if (!business) return NO_DATA;
      const [earnings, list] = await Promise.all([
        getProviderEarnings(client, business.id),
        listProviderPayouts(client, business.id),
      ]);
      return { summary: { ...earnings, providerId: business.id }, payouts: list };
    },
    { empty: NO_DATA, sample: NO_DATA }
  );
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
      const badAmount = request.success || request.error.issues.some((issue) => issue.path[0] === 'amount');
      setFormError(
        badAmount
          ? t('dash-work:payouts.badAmount', { min: money(MIN_AMOUNT), max: money(summary.availableBalance) })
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
    const { error } = await state.save(async (client) => void (await requestProviderPayout(client, request.data)));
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
    <Page
      title={`💼 ${isBangla ? 'উপার্জন ও পে-আউট' : 'Earnings & Payouts'}`}
      subtitle={
        isBangla
          ? 'সেবার আয় দেখুন এবং বিকাশ, নগদ বা ব্যাংক অ্যাকাউন্টে উইথড্র করুন।'
          : 'Track service revenue and withdraw to bKash, Nagad, or your bank account.'
      }
    >
      <Notice text={notice} />
      <LoadGate state={state}>
      {!summary && <NoClinicNotice />}
      {summary && (
        <Card>
          <Row label={isBangla ? 'মোট আয়' : 'Gross Revenue'} value={money(summary.grossEarnings)} />
          <Row label={t('dash-work:payouts.fee', { rate: formatNumber(Math.round(summary.commissionRate * 1000) / 10, locale) })} value={money(summary.platformCommission)} />
          <Row label={isBangla ? 'উইথড্র সম্পন্ন' : 'Total Paid Out'} value={money(summary.paidOut)} />
          <Row
            strong
            label={isBangla ? 'উত্তোলনযোগ্য ব্যালেন্স' : 'Available Balance'}
            value={money(summary.availableBalance)}
          />
          <Btn
            label={isBangla ? 'উইথড্র অনুরোধ করুন' : 'Request Payout'}
            disabled={summary.availableBalance < MIN_AMOUNT}
            onPress={() => {
              setNotice(null);
              setOpen(true);
            }}
          />
        </Card>
      )}

      <Txt bold>{isBangla ? 'উইথড্র হিস্ট্রি' : 'Payout History'}</Txt>
      {payouts.length === 0 && (
        <Txt tone="textSecondary">{isBangla ? 'এখনো কোনো পে-আউট হিস্ট্রি নেই' : 'No payout history yet.'}</Txt>
      )}
      {payouts.map((payout) => (
        <Card key={payout.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt size={16} bold>{money(payout.net_amount)}</Txt>
            <StatusTag status={payout.status} label={t(`dash-work:payouts.status.${payout.status}`)} />
          </View>
          <Txt size={12} tone="textSecondary">
            {[
              t(`dash-work:payouts.methods.${payout.payout_method}`),
              payout.account_details?.accountNumber,
              formatDate(payout.created_at, locale),
              payout.transaction_reference,
            ]
              .filter(Boolean)
              .join(' • ')}
          </Txt>
        </Card>
      ))}
      </LoadGate>

      {open && (
        <Dialog title={isBangla ? 'নতুন উইথড্র অনুরোধ' : 'Request Withdrawal'} onClose={() => setOpen(false)}>
          <AuthField label={isBangla ? 'টাকার পরিমাণ (BDT) *' : 'Amount (BDT) *'} keyboardType="numeric" {...field('amount')} />
          <Choices options={METHODS} value={method} onChange={setMethod} />
          <AuthField
            label={
              method === 'bank_transfer'
                ? isBangla ? 'ব্যাংক হিসাব নম্বর *' : 'Bank Account Number *'
                : isBangla ? 'মোবাইল নম্বর *' : 'Wallet Phone Number *'
            }
            keyboardType="number-pad"
            placeholder={method === 'bank_transfer' ? '1234567890' : '017XXXXXXXX'}
            {...field('accountNumber')}
          />
          {method === 'bank_transfer' && (
            <>
              <AuthField label={isBangla ? 'ব্যাংকের নাম *' : 'Bank Name *'} {...field('bankName')} />
              <AuthField label={isBangla ? 'শাখার নাম' : 'Branch Name'} {...field('branchName')} />
            </>
          )}
          <AuthField label={isBangla ? 'নোট (ঐচ্ছিক)' : 'Note (Optional)'} {...field('notes')} />
          {formError && <Txt size={13} tone="dangerText">{formError}</Txt>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn flex kind="secondary" label={isBangla ? 'বাতিল' : 'Cancel'} onPress={() => setOpen(false)} />
            <Btn flex disabled={submitting} label={isBangla ? 'নিশ্চিত করুন' : 'Confirm'} onPress={submit} />
          </View>
        </Dialog>
      )}
    </Page>
  );
}
