import React, { useState } from 'react';
import { View } from '../../features/theme/primitives';
import { listAdminPayoutQueue, processProviderPayout, type ProviderPayoutItem } from '@pranora/api';
import { formatCurrency, formatDate, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Card, Choices, Dialog, Notice, Page, StatusTag, Txt } from '../../features/payments/kit';
import { useLiveData } from '../../hooks/useLiveData';
import { SAMPLE_PAYOUTS } from '../../lib/samples';

type Filter = 'all' | 'pending' | 'processing' | 'completed' | 'rejected';

export default function AdminPayoutsScreen() {
  const { isBangla, locale } = useLocale();
  const [filter, setFilter] = useState<Filter>('pending');
  const [queue, state] = useLiveData<ProviderPayoutItem[]>((client) => listAdminPayoutQueue(client, { status: filter }), {
    empty: [],
    sample: SAMPLE_PAYOUTS,
    deps: [filter],
  });
  const [selected, setSelected] = useState<ProviderPayoutItem | null>(null);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const close = () => {
    setSelected(null);
    setReference('');
    setNote('');
  };

  const act = async (action: 'completed' | 'rejected') => {
    if (!selected) return;
    setBusy(true);
    const { error } = await state.save(async (client) => {
      await processProviderPayout(client, {
        payoutId: selected.id,
        action,
        reference: reference.trim() || undefined,
        notes: note.trim() || undefined,
      });
    });
    setBusy(false);
    setNotice(
      error ??
        (action === 'completed'
          ? isBangla ? 'পে-আউট সম্পন্ন করা হয়েছে!' : 'Payout marked as completed!'
          : isBangla ? 'পে-আউট বাতিল করা হয়েছে।' : 'Payout rejected.')
    );
    close();
  };

  return (
    <Page
      title={`🏦 ${isBangla ? 'প্রোভাইডার পে-আউট তালিকা' : 'Provider Payout Queue'}`}
      subtitle={
        isBangla
          ? 'ক্লিনিক ও সেবা প্রদানকারীদের উইথড্র অনুরোধ যাচাই ও নিষ্পত্তি করুন।'
          : 'Review and settle withdrawal requests from clinics and providers.'
      }
    >
      <Notice text={notice} />
      <Choices<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'all', label: isBangla ? 'সকল' : 'All' },
          { id: 'pending', label: isBangla ? 'পেন্ডিং' : 'Pending' },
          { id: 'processing', label: isBangla ? 'প্রসেসিং' : 'Processing' },
          { id: 'completed', label: isBangla ? 'সম্পন্ন' : 'Completed' },
          { id: 'rejected', label: isBangla ? 'বাতিল' : 'Rejected' },
        ]}
      />
      <LoadGate state={state}>
      {queue.length === 0 && (
        <Txt tone="textSecondary">{isBangla ? 'কোনো পে-আউট অনুরোধ নেই' : 'No payout requests in this view.'}</Txt>
      )}
      {queue.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Txt bold>{item.provider_name || 'Provider Clinic'}</Txt>
              </View>
              <Txt size={16} bold tone="accent">{formatCurrency(item.net_amount, locale)}</Txt>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <StatusTag status={item.status} />
            </View>
            <Txt size={12} tone="textSecondary">
              {[
                item.payout_method,
                item.account_details?.accountNumber,
                item.account_details?.bankName,
                formatDate(item.created_at, locale),
                item.transaction_reference,
              ]
                .filter(Boolean)
                .join(' • ')}
            </Txt>
            {item.notes && <Txt size={12} tone="textSecondary">{item.notes}</Txt>}
            {(item.status === 'pending' || item.status === 'processing') && (
              <Btn
                kind="secondary"
                label={isBangla ? 'যাচাই ও সিদ্ধান্ত' : 'Review & Settle'}
                onPress={() => {
                  setNotice(null);
                  setSelected(item);
                }}
              />
            )}
          </Card>
        ))}
      </LoadGate>

      {selected && (
        <Dialog title={isBangla ? 'পে-আউট নিশ্চিতকরণ' : 'Confirm Payout'} onClose={close}>
          <Txt size={13} tone="textSecondary">
            {`${selected.provider_name ?? ''} • ${formatCurrency(selected.net_amount, locale)} (${selected.payout_method}) • ${selected.account_details?.accountNumber ?? ''}`}
          </Txt>
          <AuthField
            label={isBangla ? 'লেনদেন রেফারেন্স *' : 'Transaction Reference *'}
            value={reference}
            onChangeText={setReference}
            placeholder="BK-TRN-998811"
          />
          <AuthField label={isBangla ? 'নোট' : 'Admin Note'} value={note} onChangeText={setNote} />
          <Btn
            disabled={busy || !reference.trim()}
            label={isBangla ? 'সম্পন্ন করুন' : 'Mark Completed'}
            onPress={() => act('completed')}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn flex kind="secondary" label={isBangla ? 'ফিরে যান' : 'Back'} onPress={close} />
            <Btn flex kind="danger" disabled={busy} label={isBangla ? 'প্রত্যাখ্যান' : 'Reject'} onPress={() => act('rejected')} />
          </View>
        </Dialog>
      )}
    </Page>
  );
}
