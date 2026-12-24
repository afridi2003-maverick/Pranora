import React, { useEffect, useState } from 'react';
import { View } from '../../features/theme/primitives';
import { listAdminPayoutQueue, processProviderPayout, type ProviderPayoutItem } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Card, Choices, Dialog, Loading, Notice, Page, StatusTag, Txt } from '../../features/payments/kit';
import { useSession } from '../../hooks/useSession';

type Filter = 'all' | 'pending' | 'processing' | 'completed' | 'rejected';

export default function AdminPayoutsScreen() {
  const { isBangla } = useLocale();
  const { supabase } = useSession();
  const [queue, setQueue] = useState<ProviderPayoutItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<ProviderPayoutItem | null>(null);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    listAdminPayoutQueue(supabase as never, { status: filter })
      .then((data) => mounted && setQueue(data))
      .catch(() => undefined)
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [filter, supabase]);

  const close = () => {
    setSelected(null);
    setReference('');
    setNote('');
  };

  const act = async (action: 'completed' | 'rejected') => {
    if (!selected) return;
    setBusy(true);
    try {
      await processProviderPayout(supabase as never, {
        payoutId: selected.id,
        action,
        reference: reference.trim() || undefined,
        notes: note.trim() || undefined,
      });
      setQueue((prev) =>
        prev.map((item) =>
          item.id === selected.id
            ? {
                ...item,
                status: action,
                transaction_reference: reference.trim() || item.transaction_reference,
                notes: note.trim() || item.notes,
              }
            : item
        )
      );
      setNotice(
        action === 'completed'
          ? isBangla ? 'পে-আউট সম্পন্ন করা হয়েছে!' : 'Payout marked as completed!'
          : isBangla ? 'পে-আউট বাতিল করা হয়েছে।' : 'Payout rejected.'
      );
    } catch {
      setNotice(isBangla ? 'ত্রুটি হয়েছে, আবার চেষ্টা করুন' : 'Failed to process payout');
    } finally {
      setBusy(false);
      close();
    }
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
      {loading && <Loading />}
      {!loading && queue.length === 0 && (
        <Txt tone="textSecondary">{isBangla ? 'কোনো পে-আউট অনুরোধ নেই' : 'No payout requests in this view.'}</Txt>
      )}
      {!loading &&
        queue.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Txt bold>{item.provider_name || 'Provider Clinic'}</Txt>
              </View>
              <Txt size={16} bold tone="accent">{`৳${item.net_amount}`}</Txt>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <StatusTag status={item.status} />
            </View>
            <Txt size={12} tone="textSecondary">
              {[
                item.payout_method,
                item.account_details?.accountNumber,
                item.account_details?.bankName,
                new Date(item.created_at).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB'),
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

      {selected && (
        <Dialog title={isBangla ? 'পে-আউট নিশ্চিতকরণ' : 'Confirm Payout'} onClose={close}>
          <Txt size={13} tone="textSecondary">
            {`${selected.provider_name ?? ''} • ৳${selected.net_amount} (${selected.payout_method}) • ${selected.account_details?.accountNumber ?? ''}`}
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
