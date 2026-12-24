import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { verifyPayment } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Btn, Card, Loading, Page, Row, Txt } from '../../features/payments/kit';
import { useSession } from '../../hooks/useSession';

/** Payment gateway result. Same rules as the web page: the server decides, not the link. */
export default function CheckoutCallbackScreen() {
  const router = useRouter();
  const { isBangla } = useLocale();
  const { supabase } = useSession();
  const params = useLocalSearchParams<Record<'status' | 'tran_id' | 'val_id' | 'amount' | 'card_type', string>>();
  const status = params.status ?? 'success';
  const tranId = params.tran_id ?? '';
  const cardType = params.card_type ?? 'bKash';
  const [verified, setVerified] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    const verify = async () => {
      if (status !== 'success' || !tranId) return false;
      // Local demo payments have no server record to check
      if (!supabase) return __DEV__;
      const { data } = await supabase.from('payments').select('status').eq('gateway_tran_id', tranId).maybeSingle();
      if ((data as { status?: string } | null)?.status === 'paid') return true;
      const result = await verifyPayment(supabase, { transactionId: tranId, valId: params.val_id, cardType });
      return Boolean(result.success && result.status === 'paid');
    };
    verify()
      .catch(() => false)
      .then((ok) => mounted && setVerified(ok));
    return () => {
      mounted = false;
    };
  }, [status, tranId, params.val_id, cardType, supabase]);

  if (verified === null) {
    return (
      <Page>
        <Loading />
        <Txt align="center">{isBangla ? 'পেমেন্ট যাচাই করা হচ্ছে...' : 'Verifying payment status...'}</Txt>
      </Page>
    );
  }

  const cancelled = status === 'cancelled';
  const title = verified
    ? isBangla ? 'পেমেন্ট সফল হয়েছে!' : 'Payment Successful!'
    : cancelled
      ? isBangla ? 'পেমেন্ট বাতিল করা হয়েছে' : 'Payment Cancelled'
      : isBangla ? 'পেমেন্ট ব্যর্থ হয়েছে' : 'Payment Failed';
  const detail = verified
    ? isBangla
      ? 'আপনার বুকিং নিশ্চিত করা হয়েছে এবং ক্লিনিকে জানানো হয়েছে।'
      : 'Your booking is confirmed and sent to the clinic.'
    : isBangla
      ? 'লেনদেনটি সম্পন্ন করা সম্ভব হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
      : 'Transaction could not be completed. Please try again.';

  return (
    <Page>
      <Card>
        <Txt size={44} align="center">
          {verified ? '🎉' : cancelled ? '⏸️' : '❌'}
        </Txt>
        <Txt size={20} bold align="center">
          {title}
        </Txt>
        <Txt size={13} tone="textSecondary" align="center">
          {detail}
        </Txt>
      </Card>
      <Card>
        <Row label={isBangla ? 'ট্রানজ্যাকশন আইডি' : 'Transaction ID'} value={tranId || '—'} />
        <Row label={isBangla ? 'পেমেন্ট মাধ্যম' : 'Method'} value={cardType} />
        <Row strong label={isBangla ? 'অর্থের পরিমাণ' : 'Amount'} value={`৳${params.amount ?? '0'}`} />
      </Card>
      <Btn
        label={isBangla ? 'আমার বুকিংস দেখুন' : 'View My Bookings'}
        onPress={() => router.replace('/bookings' as never)}
      />
      <Btn
        kind="secondary"
        label={isBangla ? 'হোম পেইজে যান' : 'Back to Home'}
        onPress={() => router.replace('/')}
      />
    </Page>
  );
}
