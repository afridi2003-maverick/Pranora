import React, { useEffect, useState } from 'react';
import { View } from '../../features/theme/primitives';
import { listRefundRequests, processPaymentRefund, type RefundRequestItem } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Card, Choices, Dialog, Loading, Notice, Page, StatusTag, Txt } from '../../features/payments/kit';
import { useSession } from '../../hooks/useSession';

type Filter = 'all' | 'requested' | 'processed' | 'rejected';

export default function AdminRefundsScreen() {
  const { isBangla } = useLocale();
  const { supabase } = useSession();
  const [requests, setRequests] = useState<RefundRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<RefundRequestItem | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    listRefundRequests(supabase as never, { status: filter })
      .then((data) => mounted && setRequests(data))
      .catch(() => undefined)
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [filter, supabase]);

  const close = () => {
    setSelected(null);
    setNote('');
  };

  const act = async (action: 'approved' | 'rejected') => {
    if (!selected) return;
    setBusy(true);
    try {
      await processPaymentRefund(supabase as never, {
        paymentId: selected.id,
        action,
        adminNote: note.trim() || undefined,
      });
      setRequests((prev) =>
        prev.map((item) =>
          item.id === selected.id
            ? {
                ...item,
                refund_status: action === 'approved' ? 'processed' : 'rejected',
                refund_admin_note: note.trim() || null,
                refunded_at: action === 'approved' ? new Date().toISOString() : null,
              }
            : item
        )
      );
      setNotice(
        action === 'approved'
          ? isBangla ? 'রিফান্ড সম্পন্ন হয়েছে!' : 'Refund approved and processed!'
          : isBangla ? 'রিফান্ড অনুরোধ বাতিল করা হয়েছে।' : 'Refund request rejected.'
      );
    } catch {
      setNotice(isBangla ? 'ত্রুটি হয়েছে, আবার চেষ্টা করুন' : 'Error processing refund');
    } finally {
      setBusy(false);
      close();
    }
  };

  return (
    <Page
      title={`💰 ${isBangla ? 'রিফান্ড ব্যবস্থাপনা' : 'Refund Management'}`}
      subtitle={
        isBangla
          ? 'বাতিল হওয়া বুকিং ও সেবার রিফান্ড অনুরোধ যাচাই ও নিষ্পত্তি করুন।'
          : 'Review and settle refund requests for cancelled bookings and services.'
      }
    >
      <Notice text={notice} />
      <Choices<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'all', label: isBangla ? 'সকল' : 'All' },
          { id: 'requested', label: isBangla ? 'পেন্ডিং' : 'Pending' },
          { id: 'processed', label: isBangla ? 'সম্পন্ন' : 'Processed' },
          { id: 'rejected', label: isBangla ? 'বাতিল' : 'Rejected' },
        ]}
      />
      {loading && <Loading />}
      {!loading && requests.length === 0 && (
        <Txt tone="textSecondary">{isBangla ? 'কোনো রিফান্ড অনুরোধ নেই' : 'No refund requests in this view.'}</Txt>
      )}
      {!loading &&
        requests.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Txt bold>{item.customer_name || item.customer_phone || 'Customer'}</Txt>
              </View>
              <Txt size={16} bold tone="accent">{`৳${item.refund_amount}`}</Txt>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <StatusTag status={item.refund_status} />
            </View>
            <Txt size={12} tone="textSecondary">
              {[
                item.gateway_tran_id,
                item.method,
                new Date(item.created_at).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB'),
              ].join(' • ')}
            </Txt>
            {item.refund_reason && (
              <Txt size={13}>{`${isBangla ? 'কারণ' : 'Reason'}: ${item.refund_reason}`}</Txt>
            )}
            {item.refund_admin_note && (
              <Txt size={12} tone="textSecondary">
                {`${isBangla ? 'প্রশাসক নোট' : 'Admin Note'}: ${item.refund_admin_note}`}
              </Txt>
            )}
            {item.refund_status === 'requested' && (
              <Btn
                kind="secondary"
                label={isBangla ? 'যাচাই ও সিদ্ধান্ত' : 'Review & Action'}
                onPress={() => {
                  setNotice(null);
                  setSelected(item);
                }}
              />
            )}
          </Card>
        ))}

      {selected && (
        <Dialog title={isBangla ? 'রিফান্ড প্রক্রিয়াকরণ' : 'Process Refund'} onClose={close}>
          <Txt size={13} tone="textSecondary">
            {`${selected.customer_name ?? ''} • ৳${selected.refund_amount} (${selected.method})`}
          </Txt>
          <AuthField
            label={isBangla ? 'প্রশাসক নোট / রিফান্ড আইডি' : 'Admin Note / Refund Reference'}
            value={note}
            onChangeText={setNote}
          />
          <Btn disabled={busy} label={isBangla ? 'রিফান্ড সম্পন্ন করুন' : 'Approve & Refund'} onPress={() => act('approved')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn flex kind="secondary" label={isBangla ? 'ফিরে যান' : 'Back'} onPress={close} />
            <Btn flex kind="danger" disabled={busy} label={isBangla ? 'প্রত্যাখ্যান' : 'Reject'} onPress={() => act('rejected')} />
          </View>
        </Dialog>
      )}
    </Page>
  );
}
