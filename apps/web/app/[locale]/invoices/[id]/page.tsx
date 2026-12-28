'use client';

/**
 * apps/web/app/[locale]/invoices/[id]/page.tsx
 * Task: PAY-3 — Digital Invoice View & Receipt (Printable)
 * Owner: Afridi | Sprint: S8
 */

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, FileText, Printer, Phone, Smartphone } from '@pranora/ui';
import { getBookingInvoice, type InvoiceData } from '@pranora/api';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';

export default function InvoicePage() {
  const { t, isBangla } = useLocale();
  const params = useParams();
  const router = useRouter();
  const bookingId = (params?.id as string) ?? '';

  const [invoice, , loadState] = useLiveData<InvoiceData | null>(
    (client) => getBookingInvoice(client, bookingId),
    { empty: null, sample: () => getBookingInvoice(null, bookingId), deps: [bookingId] }
  );

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  if (loadState.status !== 'ready') {
    return (
      <main className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="sr-only">{isBangla ? 'চালান' : 'Invoice'}</h1>
        <LoadGate state={loadState}>{null}</LoadGate>
      </main>
    );
  }

  if (!invoice) {
    return (
      <main className="min-h-screen bg-app-bg flex items-center justify-center p-4">
        <Card className="p-8 text-center space-y-4">
          <p className="text-xl"><FileText className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></p>
          <h1 className="text-sm font-semibold text-content-primary">
            {isBangla ? 'চালান খুঁজে পাওয়া যায়নি' : 'Invoice not found'}
          </h1>
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
            {isBangla ? 'ফিরে যান' : 'Go back'}
          </Button>
        </Card>
      </main>
    );
  }

  const isPaid = invoice.paymentStatus === 'paid';
  const isRefunded = invoice.paymentStatus === 'refunded';

  return (
    <main className="min-h-screen bg-app-bg py-8 px-4 font-bangla print:p-0 print:bg-white">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Navigation & Actions Bar (Hidden on print) */}
        <div className="flex justify-between items-center print:hidden">
          <button
            onClick={() => router.back()}
            className="min-h-[48px] text-base text-content-secondary hover:text-content-primary flex items-center gap-1 cursor-pointer"
          >
            ← {isBangla ? 'পেছনে যান' : 'Back'}
          </button>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={handlePrint}>
              <Printer className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'প্রিন্ট / ডাউনলোড (PDF)' : 'Print / Download (PDF)'}
            </Button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <Card className="p-8 sm:p-12 bg-app-card shadow-xl border-stroke-subtle rounded-2xl print:shadow-none print:border-none print:rounded-none">
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-6 border-b border-stroke-subtle">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-black text-accent">Pranora</span>
                <span className="text-xs px-2 py-0.5 rounded bg-app-tinted text-accent font-bold">
                  {isBangla ? 'অফিসিয়াল রসিদ' : 'Official Receipt'}
                </span>
              </div>
              <p className="text-xs text-content-secondary mt-1">
                {isBangla ? 'বাংলাদেশের সমন্বিত ভেটেরিনারি ও পেট কেয়ার প্ল্যাটফর্ম' : 'Unified Veterinary & Pet Care Platform, Bangladesh'}
              </p>
              <p className="text-xs text-content-secondary">https://pranora.com.bd</p>
            </div>

            <div className="sm:text-right">
              <h1 className="text-2xl font-black tracking-tight text-content-primary uppercase">
                {isBangla ? 'চালান / মানি রিসিট' : 'Invoice / Receipt'}
              </h1>
              <p className="font-mono text-sm font-bold text-primary mt-1">{invoice.invoiceNumber}</p>
              <div className="mt-2">
                <Chip
                  variant="filter"
                  isSelected={isPaid}
                  label={
                    isPaid
                      ? isBangla ? 'পরিশোধিত' : 'PAID'
                      : isRefunded
                      ? isBangla ? 'রিফান্ডকৃত' : 'REFUNDED'
                      : isBangla ? 'অপরিশোধিত' : 'PENDING'
                  }
                />
              </div>
            </div>
          </div>

          {/* Parties Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-stroke-subtle text-xs">
            <div>
              <p className="font-bold text-content-secondary uppercase tracking-wider mb-2">
                {isBangla ? 'সেবা প্রদানকারী ক্লিনিক / ডাক্তার:' : 'Billed By (Provider):'}
              </p>
              <p className="font-bold text-sm text-content-primary">
                {isBangla ? invoice.provider.nameBn : invoice.provider.nameEn}
              </p>
              {invoice.provider.phone && (
                <p className="text-content-secondary mt-0.5"><Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {invoice.provider.phone}</p>
              )}
              <p className="text-content-secondary">{isBangla ? 'ঢাকা, বাংলাদেশ' : 'Dhaka, Bangladesh'}</p>
            </div>

            <div className="sm:text-right">
              <p className="font-bold text-content-secondary uppercase tracking-wider mb-2">
                {isBangla ? 'গ্রাহকের বিবরণ:' : 'Billed To (Customer):'}
              </p>
              <p className="font-bold text-sm text-content-primary">{invoice.customer.name}</p>
              {invoice.customer.phone && (
                <p className="text-content-secondary mt-0.5"><Smartphone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {invoice.customer.phone}</p>
              )}
              <p className="text-content-secondary mt-2">
                {isBangla ? 'তারিখ:' : 'Date:'}{' '}
                <span className="font-semibold text-content-primary">
                  {formatDate(invoice.issuedAt, isBangla ? 'bn' : 'en')}
                </span>
              </p>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="py-6 border-b border-stroke-subtle">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stroke-subtle/80 text-content-secondary uppercase">
                  <th className="py-2.5 font-bold">{isBangla ? 'সেবার বিবরণ' : 'Description'}</th>
                  <th className="py-2.5 text-center font-bold">{isBangla ? 'পরিমাণ' : 'Qty'}</th>
                  <th className="py-2.5 text-right font-bold">{isBangla ? 'একক মূল্য' : 'Unit Price'}</th>
                  <th className="py-2.5 text-right font-bold">{isBangla ? 'মোট' : 'Amount'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stroke-subtle/50 text-content-primary">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-3 font-medium">{item.description}</td>
                    <td className="py-3 text-center">{formatNumber(item.quantity, isBangla ? 'bn' : 'en')}</td>
                    <td className="py-3 text-right">৳{formatNumber(item.unitPrice, isBangla ? 'bn' : 'en')}</td>
                    <td className="py-3 text-right font-bold">৳{formatNumber(item.total, isBangla ? 'bn' : 'en')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Calculation & Payment Info */}
          <div className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-1.5 text-content-secondary bg-app-elevated p-4 rounded-xl border border-stroke-subtle">
              <p className="font-bold text-content-primary uppercase text-[10px] tracking-wider mb-1">
                {isBangla ? 'পেমেন্ট লেনদেন বিবরণ' : 'Payment Details'}
              </p>
              <p>
                {isBangla ? 'মাধ্যম:' : 'Method:'}{' '}
                <span className="font-semibold uppercase text-content-primary">{t(`common:payMethod.${invoice.paymentMethod.toLowerCase()}`)}</span>
              </p>
              {invoice.transactionId && (
                <p className="font-mono text-[11px]">
                  {isBangla ? 'ট্রানজ্যাকশন আইডি:' : 'Txn ID:'}{' '}
                  <span className="font-semibold text-content-primary">{invoice.transactionId}</span>
                </p>
              )}
              <p>
                {isBangla ? 'অবস্থা:' : 'Status:'}{' '}
                <span className="font-bold text-accent uppercase">
                  {t(`common:payState.${invoice.paymentStatus}`)}
                </span>
              </p>
            </div>

            <div className="space-y-2 text-right">
              <div className="flex justify-between text-content-secondary">
                <span>{isBangla ? 'উপ-মোট:' : 'Subtotal:'}</span>
                <span className="font-semibold text-content-primary">৳{formatNumber(invoice.subtotal, isBangla ? 'bn' : 'en')}</span>
              </div>
              <div className="flex justify-between text-content-secondary">
                <span>{isBangla ? 'ছাড়:' : 'Discount:'}</span>
                <span className="font-semibold text-content-primary">৳{formatNumber(invoice.discount, isBangla ? 'bn' : 'en')}</span>
              </div>
              <div className="flex justify-between text-content-secondary">
                <span>{isBangla ? 'ভ্যাট / ট্যাক্স (০%):' : 'VAT / Tax (0%):'}</span>
                <span className="font-semibold text-content-primary">৳{formatNumber(invoice.tax, isBangla ? 'bn' : 'en')}</span>
              </div>
              <div className="flex justify-between text-base font-black text-accent border-t border-stroke-subtle pt-2">
                <span>{isBangla ? 'সর্বমোট পরিশোধিত:' : 'Grand Total:'}</span>
                <span>৳{formatNumber(invoice.total, isBangla ? 'bn' : 'en')}</span>
              </div>
            </div>
          </div>

          {/* Footer Note */}
          <div className="mt-8 pt-4 border-t border-stroke-subtle/50 text-[11px] text-content-secondary text-center">
            <p>
              {isBangla
                ? 'প্রাণোরা ব্যবহার করার জন্য ধন্যবাদ। এই চালানটি কম্পিউটার জেনারেটেড এবং কোনো স্বাক্ষরের প্রয়োজন নেই।'
                : 'Thank you for choosing Pranora. This is a computer generated invoice and requires no physical signature.'}
            </p>
            <p className="text-[10px] mt-0.5 text-content-secondary">
              {isBangla ? 'সহায়তা:' : 'Support:'} support@pranora.com.bd | {isBangla ? 'হেল্পলাইন:' : 'Helpline:'} +880 9612-PRANORA
            </p>
          </div>
        </Card>
      </div>
    </main>
  );
}
