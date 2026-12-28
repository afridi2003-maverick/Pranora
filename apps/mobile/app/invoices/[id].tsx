import React, { useEffect, useState } from 'react';
import { Share } from 'react-native';
import { View } from '../../features/theme/primitives';
import { useLocalSearchParams } from 'expo-router';
import { getBookingInvoice, type InvoiceData } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Btn, Card, Loading, Page, Row, StatusTag, Txt } from '../../features/payments/kit';
import { useSession } from '../../hooks/useSession';

export default function InvoiceScreen() {
  const { isBangla } = useLocale();
  const { supabase } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    // Without Supabase this returns sample data
    getBookingInvoice(supabase as never, id ?? 'demo-booking-1')
      .then((data) => mounted && setInvoice(data))
      .catch(() => undefined)
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [id, supabase]);

  if (loading || !invoice) {
    return (
      <Page>
        {loading ? <Loading /> : <Txt align="center">{isBangla ? 'চালান খুঁজে পাওয়া যায়নি' : 'Invoice not found'}</Txt>}
      </Page>
    );
  }

  const provider = isBangla ? invoice.provider.nameBn : invoice.provider.nameEn;
  const issued = new Date(invoice.issuedAt).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Dhaka',
  });

  const share = () =>
    Share.share({
      message: [
        `Pranora ${invoice.invoiceNumber}`,
        provider,
        ...invoice.items.map((item) => `${item.description} × ${item.quantity}: ৳${item.total}`),
        `${isBangla ? 'সর্বমোট' : 'Total'}: ৳${invoice.total}`,
      ].join('\n'),
    }).catch(() => undefined);

  return (
    <Page>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt size={22} bold tone="accent">
            Pranora
          </Txt>
          <StatusTag status={invoice.paymentStatus} />
        </View>
        <Txt size={16} bold>
          {isBangla ? 'চালান / মানি রিসিট' : 'Invoice / Receipt'}
        </Txt>
        <Row label={isBangla ? 'চালান নম্বর' : 'Invoice no.'} value={invoice.invoiceNumber} />
        <Row label={isBangla ? 'তারিখ' : 'Date'} value={issued} />
      </Card>

      <Card>
        <Txt size={12} bold tone="textSecondary">
          {isBangla ? 'সেবা প্রদানকারী' : 'Billed By'}
        </Txt>
        <Txt bold>{provider}</Txt>
        {invoice.provider.phone && <Txt size={13} tone="textSecondary">{`📞 ${invoice.provider.phone}`}</Txt>}
        <Txt size={12} bold tone="textSecondary">
          {isBangla ? 'গ্রাহক' : 'Billed To'}
        </Txt>
        <Txt bold>{invoice.customer.name}</Txt>
        {invoice.customer.phone && <Txt size={13} tone="textSecondary">{`📱 ${invoice.customer.phone}`}</Txt>}
      </Card>

      <Card>
        {invoice.items.map((item, index) => (
          <Row
            key={index}
            label={`${item.description}\n${item.quantity} × ৳${item.unitPrice}`}
            value={`৳${item.total}`}
          />
        ))}
      </Card>

      <Card>
        <Row label={isBangla ? 'উপ-মোট' : 'Subtotal'} value={`৳${invoice.subtotal}`} />
        <Row label={isBangla ? 'ছাড়' : 'Discount'} value={`৳${invoice.discount}`} />
        <Row label={isBangla ? 'ভ্যাট / ট্যাক্স' : 'VAT / Tax'} value={`৳${invoice.tax}`} />
        <Row strong label={isBangla ? 'সর্বমোট' : 'Grand Total'} value={`৳${invoice.total} ${invoice.currency}`} />
        <Row label={isBangla ? 'মাধ্যম' : 'Method'} value={invoice.paymentMethod} />
        {invoice.transactionId && (
          <Row label={isBangla ? 'ট্রানজ্যাকশন আইডি' : 'Txn ID'} value={invoice.transactionId} />
        )}
      </Card>

      <Btn label={isBangla ? 'শেয়ার করুন' : 'Share'} onPress={share} />
      <Txt size={12} tone="textSecondary" align="center">
        {isBangla
          ? 'এই চালানটি কম্পিউটার জেনারেটেড এবং কোনো স্বাক্ষরের প্রয়োজন নেই।'
          : 'This is a computer generated invoice and requires no physical signature.'}
      </Txt>
    </Page>
  );
}
