import React, { useEffect, useState } from 'react';
import { View } from '../../features/theme/primitives';
import {
  getProviderEarnings,
  listProviderPayouts,
  requestProviderPayout,
  type ProviderEarningsSummary,
  type ProviderPayoutItem,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Card, Choices, Dialog, Loading, Notice, Page, Row, StatusTag, Txt } from '../../features/payments/kit';
import { useSession } from '../../hooks/useSession';

const MIN_AMOUNT = 500;
const METHODS = [
  { id: 'bkash', label: 'bKash' },
  { id: 'nagad', label: 'Nagad' },
  { id: 'bank_transfer', label: 'Bank' },
] as const;
type Method = (typeof METHODS)[number]['id'];

const EMPTY = { amount: '5000', accountNumber: '', bankName: '', branchName: '', notes: '' };

export default function ProviderPayoutsScreen() {
  const { isBangla } = useLocale();
  const { supabase } = useSession();
  // Same sample provider as the web page until providers are linked to accounts
  const providerId = 'demo-provider-1';

  const [summary, setSummary] = useState<ProviderEarningsSummary | null>(null);
  const [payouts, setPayouts] = useState<ProviderPayoutItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<Method>('bkash');
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      getProviderEarnings(supabase as never, providerId),
      listProviderPayouts(supabase as never, providerId),
    ])
      .then(([earnings, list]) => {
        if (!mounted) return;
        setSummary(earnings);
        setPayouts(list);
      })
      .catch(() => undefined)
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [supabase]);

  const field = (name: keyof typeof EMPTY) => ({
    value: form[name],
    onChangeText: (value: string) => {
      setForm((prev) => ({ ...prev, [name]: value }));
      setFormError(null);
    },
  });

  const submit = async () => {
    const amount = Number(form.amount);
    const accountNumber = form.accountNumber.trim();
    if (!(amount >= MIN_AMOUNT)) {
      setFormError(isBangla ? 'সর্বনিম্ন উইথড্র ৫০০ টাকা' : 'Minimum withdrawal is 500 BDT');
      return;
    }
    if (summary && amount > summary.availableBalance) {
      setFormError(isBangla ? 'ব্যালেন্সের চেয়ে বেশি তোলা যাবে না' : 'Amount is more than the available balance');
      return;
    }
    if (!accountNumber || (method === 'bank_transfer' && !form.bankName.trim())) {
      setFormError(isBangla ? 'অ্যাকাউন্টের তথ্য পূরণ করুন' : 'Fill in the account details');
      return;
    }

    setSubmitting(true);
    try {
      await requestProviderPayout(supabase as never, {
        providerId,
        amount,
        method,
        accountDetails: {
          accountNumber,
          ...(method === 'bank_transfer' && { bankName: form.bankName.trim(), branchName: form.branchName.trim() }),
        },
        notes: form.notes.trim() || undefined,
      });
      setPayouts((prev) => [
        {
          id: `po-${Date.now()}`,
          provider_id: providerId,
          amount,
          commission_deducted: 0,
          net_amount: amount,
          currency: 'BDT',
          status: 'pending',
          payout_method: method,
          account_details: { accountNumber },
          transaction_reference: null,
          processed_at: null,
          notes: form.notes.trim() || null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setSummary(
        (prev) =>
          prev && {
            ...prev,
            availableBalance: prev.availableBalance - amount,
            pendingPayout: prev.pendingPayout + amount,
          }
      );
      setForm(EMPTY);
      setOpen(false);
      setNotice(isBangla ? 'উইথড্র অনুরোধ পাঠানো হয়েছে!' : 'Withdrawal request submitted!');
    } catch {
      setFormError(isBangla ? 'অনুরোধ ব্যর্থ হয়েছে' : 'Failed to submit withdrawal request');
    } finally {
      setSubmitting(false);
    }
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
      {summary && (
        <Card>
          <Row label={isBangla ? 'মোট আয়' : 'Gross Revenue'} value={`৳${summary.grossEarnings}`} />
          <Row label={isBangla ? 'প্ল্যাটফর্ম ফি (১০%)' : 'Platform Fee (10%)'} value={`৳${summary.platformCommission}`} />
          <Row label={isBangla ? 'উইথড্র সম্পন্ন' : 'Total Paid Out'} value={`৳${summary.paidOut}`} />
          <Row
            strong
            label={isBangla ? 'উত্তোলনযোগ্য ব্যালেন্স' : 'Available Balance'}
            value={`৳${summary.availableBalance}`}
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
      {loading && <Loading />}
      {!loading && payouts.length === 0 && (
        <Txt tone="textSecondary">{isBangla ? 'এখনো কোনো পে-আউট হিস্ট্রি নেই' : 'No payout history yet.'}</Txt>
      )}
      {payouts.map((payout) => (
        <Card key={payout.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt size={16} bold>{`৳${payout.net_amount}`}</Txt>
            <StatusTag status={payout.status} />
          </View>
          <Txt size={12} tone="textSecondary">
            {[
              payout.payout_method,
              payout.account_details?.accountNumber,
              new Date(payout.created_at).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB'),
              payout.transaction_reference,
            ]
              .filter(Boolean)
              .join(' • ')}
          </Txt>
        </Card>
      ))}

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
