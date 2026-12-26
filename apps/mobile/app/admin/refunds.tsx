import React, { useState } from 'react';
import { View } from '../../features/theme/primitives';
import { listRefundRequests, processPaymentRefund, type RefundRequestItem } from '@pranora/api';
import { formatCurrency, formatDate, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Card, Choices, Dialog, Notice, Page, StatusTag, Txt } from '../../features/payments/kit';
import { useLiveData } from '../../hooks/useLiveData';
import { SAMPLE_REFUNDS } from '../../lib/samples';

type Filter = 'all' | 'requested' | 'processed' | 'rejected';

export default function AdminRefundsScreen() {
  const { isBangla, locale } = useLocale();
  const [filter, setFilter] = useState<Filter>('requested');
  const [requests, state] = useLiveData<RefundRequestItem[]>((client) => listRefundRequests(client, { status: filter }), {
    empty: [],
    sample: SAMPLE_REFUNDS,
    deps: [filter],
  });
  const [selected, setSelected] = useState<RefundRequestItem | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const close = () => {
    setSelected(null);
    setNote('');
  };

  const act = async (action: 'approved' | 'rejected') => {
    if (!selected) return;
    setBusy(true);
    const { error } = await state.save(async (client) => {
      await processPaymentRefund(client, {
        paymentId: selected.id,
        action,
        adminNote: note.trim() || undefined,
      });
    });
    setBusy(false);
    setNotice(
      error ??
        (action === 'approved'
          ? isBangla ? 'রিফান্ড সম্পন্ন হয়েছে!' : 'Refund approved and processed!'
          : isBangla ? 'রিফান্ড অনুরোধ বাতিল করা হয়েছে।' : 'Refund request rejected.')
    );
    close();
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
      <LoadGate state={state}>
      {requests.length === 0 && (
        <Txt tone="textSecondary">{isBangla ? 'কোনো রিফান্ড অনুরোধ নেই' : 'No refund requests in this view.'}</Txt>
      )}
      {requests.map((item) => (
          <Card key={item.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Txt bold>{item.customer_name || item.customer_phone || 'Customer'}</Txt>
              </View>
              <Txt size={16} bold tone="accent">{formatCurrency(item.refund_amount, locale)}</Txt>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <StatusTag status={item.refund_status} />
            </View>
            <Txt size={12} tone="textSecondary">
              {[
                item.gateway_tran_id,
                item.method,
                formatDate(item.created_at, locale),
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
      </LoadGate>

      {selected && (
        <Dialog title={isBangla ? 'রিফান্ড প্রক্রিয়াকরণ' : 'Process Refund'} onClose={close}>
          <Txt size={13} tone="textSecondary">
            {`${selected.customer_name ?? ''} • ${formatCurrency(selected.refund_amount, locale)} (${selected.method})`}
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
