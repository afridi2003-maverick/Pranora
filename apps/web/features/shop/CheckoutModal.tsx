'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { GUEST_ORDER_MESSAGES, GuestOrderError } from '@pranora/api';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Modal, Button, Input, Textarea, CheckCircle2, Smartphone, Truck, Wallet } from '@pranora/ui';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { useSession } from '../../hooks/useSession';
import { loginHref } from '../../lib/auth-redirect';
import { bdPhoneRegex, normalizeBdPhoneInput, type CartItem, type CreateShopOrderInput } from '@pranora/validation';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  providerId: string;
  onConfirmOrder: (orderInput: CreateShopOrderInput) => Promise<{
    order_id: string;
    order_code: string;
    total: number;
    payment_method: string;
  }>;
  onOrderSuccess: (orderCode: string) => void;
}

export function CheckoutModal({
  isOpen,
  onClose,
  items,
  providerId,
  onConfirmOrder,
  onOrderSuccess,
}: CheckoutModalProps) {
  const { t, isBangla, locale } = useLocale();

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [deliveryArea, setDeliveryArea] = useState<'dhaka' | 'outside'>('dhaka');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('cash');
  const [notes, setNotes] = useState('');
  const { needsSignIn: isGuest } = useSession();
  const { available, pay } = useOnlinePayment();
  // Online payment belongs to an account
  const canPayOnline = available && !isGuest;
  // The same number is sent when an order is retried, so it cannot be placed twice.
  // Another shop means another order, which needs its own number.
  const orderRef = useRef<{ id: string; shop: string } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payNotice, setPayNotice] = useState<string | null>(null);
  const [createdOrderCode, setCreatedOrderCode] = useState<string | null>(null);
  const [createdOrderTotal, setCreatedOrderTotal] = useState<number | null>(null);

  const subtotal = items.reduce((acc, item) => {
    const price = item.product.sale_price ?? item.product.price;
    return acc + price * item.quantity;
  }, 0);

  const deliveryFee = deliveryArea === 'dhaka' ? 60 : 120;
  const total = subtotal + deliveryFee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (items.length === 0) {
      setErrorMsg(isBangla ? 'আপনার কার্ট খালি। আগে পণ্য যোগ করুন।' : 'Your cart is empty. Please add items first.');
      return;
    }

    // A guest has no profile, so the shop knows the name only from here
    if (isGuest && !customerName.trim()) {
      setErrorMsg(t('services:shop.guest.nameNeeded'));
      return;
    }

    const contactPhone = normalizeBdPhoneInput(phone);
    if (!bdPhoneRegex.test(contactPhone)) {
      setErrorMsg(isBangla ? 'সঠিক ১১ ডিজিটের ফোন নম্বর লিখুন' : 'Valid 11-digit phone number is required');
      return;
    }

    if (!shippingAddress || shippingAddress.trim().length < 5) {
      setErrorMsg(isBangla ? 'সম্পূর্ণ ডেলিভারি ঠিকানা লিখুন' : 'Complete delivery address is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const combinedNotes = [
        customerName.trim() ? `Customer: ${customerName.trim()}` : '',
        notes.trim(),
      ]
        .filter(Boolean)
        .join(' | ');

      if (orderRef.current?.shop !== providerId) {
        orderRef.current = { id: crypto.randomUUID(), shop: providerId };
      }

      const orderPayload: CreateShopOrderInput = {
        provider_id: providerId,
        shipping_address: `${shippingAddress} (${deliveryArea === 'dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})`,
        phone: contactPhone,
        items: items.map((it) => ({
          product_id: it.product.id,
          quantity: it.quantity,
        })),
        payment_method: isGuest ? 'cash' : paymentMethod,
        delivery_fee: deliveryFee,
        notes: combinedNotes || undefined,
        client_ref: orderRef.current.id,
      };

      const result = await onConfirmOrder(orderPayload);
      setCreatedOrderTotal(result.total);
      setCreatedOrderCode(result.order_code);
      orderRef.current = null;
      onOrderSuccess(result.order_code);
      if (paymentMethod === 'card' && canPayOnline) {
        try {
          await pay({ orderId: result.order_id }, 'card');
        } catch (payErr) {
          console.error('Payment could not be started', payErr);
          setPayNotice(t('booking:online.orderSavedPayFailed'));
        }
      }
    } catch (err) {
      if (err instanceof GuestOrderError) {
        setErrorMsg(t(GUEST_ORDER_MESSAGES[err.code]));
        return;
      }
      console.error('Order failed', err);
      const outOfStock = err instanceof Error && /insufficient stock|not available/i.test(err.message);
      setErrorMsg(t(outOfStock ? 'services:shop.outOfStockNow' : 'services:shop.orderFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleModalClose = () => {
    if (createdOrderCode) {
      setCreatedOrderCode(null);
      setCreatedOrderTotal(null);
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      title={
        createdOrderCode
          ? isBangla ? 'অর্ডার সফল হয়েছে!' : 'Order Successful!'
          : isBangla ? 'চেকআউট ও পেমেন্ট' : 'Checkout & Payment'
      }
      variant="center"
      className="max-w-xl w-full"
    >
      {createdOrderCode ? (
        <div className="py-6 flex flex-col items-center text-center gap-4">
          <div className="w-16 h-16 rounded-full bg-app-tinted flex items-center justify-center text-accent">
            <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <h3 className="text-xl font-bold text-content-primary">
              {isBangla ? 'আপনার অর্ডার সফলভাবে গ্রহণ করা হয়েছে!' : 'Your Order Has Been Placed!'}
            </h3>
            <p className="text-sm text-content-secondary">
              {isBangla ? 'ট্র্যাকিং কোড:' : 'Tracking Code:'}{' '}
              <span className="font-mono font-bold text-primary">{createdOrderCode}</span>
            </p>
          </div>

          <div className="bg-app-elevated border border-stroke-subtle rounded-xl p-4 w-full text-left text-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="text-content-secondary">{isBangla ? 'পেমেন্ট পদ্ধতি:' : 'Payment Method:'}</span>
              <span className="font-semibold text-content-primary">
                {paymentMethod === 'cash'
                  ? isBangla ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)'
                  : isBangla ? 'অনলাইন পেমেন্ট (SSLCommerz)' : 'Online Payment (SSLCommerz)'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-content-secondary">{isBangla ? 'সর্বমোট প্রদেয়:' : 'Total Amount:'}</span>
              <span className="font-bold text-primary">{formatCurrency(createdOrderTotal ?? total, locale)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-content-secondary">{isBangla ? 'ডেলিভারি ঠিকানা:' : 'Delivery Address:'}</span>
              <span className="font-medium text-content-primary break-words text-right">{shippingAddress}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-content-secondary">{isBangla ? 'সম্ভাব্য ডেলিভারি:' : 'Estimated Delivery:'}</span>
              <span className="font-medium text-content-primary">
                {deliveryArea === 'dhaka'
                  ? isBangla ? '১-২ কার্যদিবস' : '1-2 Business Days'
                  : isBangla ? '২-৪ কার্যদিবস' : '2-4 Business Days'}
              </span>
            </div>
          </div>

          {isGuest && (
            <p className="text-base text-content-primary">{t('services:shop.guest.keepCode')}</p>
          )}

          {payNotice && (
            <p role="alert" className="text-sm text-danger">
              {payNotice}
            </p>
          )}

          <Button variant="primary" size="md" onClick={handleModalClose} className="w-full">
            {isBangla ? 'অর্ডার সমাপ্ত করুন' : 'Done'}
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {errorMsg && (
            <div role="alert" className="bg-danger-soft border border-danger-line text-danger text-sm p-3 rounded-lg">
              {errorMsg}
            </div>
          )}

          {isGuest && (
            <div className="rounded-xl bg-app-tinted px-3 pt-3 text-base text-content-primary">
              <p>{t('services:shop.guest.note')}</p>
              <Link
                href={loginHref(locale, `/${locale}/shop`)}
                className="inline-flex min-h-[48px] items-center font-semibold text-accent underline"
              >
                {t('services:shop.guest.login')}
              </Link>
            </div>
          )}

          {/* Contact Details */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold uppercase tracking-wider text-content-secondary">
              {isBangla ? '১. যোগাযোগ তথ্য' : '1. Contact Details'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="checkout-modal-1" className="text-sm font-medium text-content-primary block mb-1">
                  {isBangla ? 'আপনার নাম' : 'Full Name'}
                  {isGuest && ' *'}
                </label>
                <Input id="checkout-modal-1"
                  required={isGuest}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={isBangla ? 'উদা: মাহির আহমেদ' : 'e.g. Mahir Ahmed'}
                />
              </div>
              <div>
                <label htmlFor="checkout-modal-2" className="text-sm font-medium text-content-primary block mb-1">
                  {isBangla ? 'মোবাইল নম্বর *' : 'Phone Number *'}
                </label>
                <Input id="checkout-modal-2"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                />
              </div>
            </div>
          </div>

          {/* Delivery Area & Address */}
          <div className="space-y-3 pt-2 border-t border-stroke-subtle">
            <h4 className="text-sm font-bold uppercase tracking-wider text-content-secondary">
              {isBangla ? '২. ডেলিভারি এলাকা ও ঠিকানা' : '2. Delivery Area & Address'}
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <label
                className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer text-sm transition-all ${
                  deliveryArea === 'dhaka'
                    ? 'border-primary bg-primary/5 font-semibold text-content-primary'
                    : 'border-stroke-subtle text-content-secondary'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryArea"
                  checked={deliveryArea === 'dhaka'}
                  onChange={() => setDeliveryArea('dhaka')}
                  className="accent-primary"
                />
                <Truck className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                <div>
                  <div className="text-content-primary">{isBangla ? 'ঢাকা মেট্রো' : 'Inside Dhaka'}</div>
                  <div className="text-sm text-content-secondary">{isBangla ? '৳৬০ (১-২ দিন)' : '৳60 (1-2 days)'}</div>
                </div>
              </label>

              <label
                className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer text-sm transition-all ${
                  deliveryArea === 'outside'
                    ? 'border-primary bg-primary/5 font-semibold text-content-primary'
                    : 'border-stroke-subtle text-content-secondary'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryArea"
                  checked={deliveryArea === 'outside'}
                  onChange={() => setDeliveryArea('outside')}
                  className="accent-primary"
                />
                <Truck className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                <div>
                  <div className="text-content-primary">{isBangla ? 'ঢাকার বাইরে' : 'Outside Dhaka'}</div>
                  <div className="text-sm text-content-secondary">{isBangla ? '৳১২০ (২-৪ দিন)' : '৳120 (2-4 days)'}</div>
                </div>
              </label>
            </div>

            <div>
              <label htmlFor="checkout-modal-3" className="text-sm font-medium text-content-primary block mb-1">
                {isBangla ? 'সম্পূর্ণ ঠিকানা (বাসা, রোড, এলাকা) *' : 'Full Delivery Address *'}
              </label>
              <Textarea id="checkout-modal-3"
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder={isBangla ? 'বাসা/ফ্ল্যাট নং, রোড, থানা, জেলা' : 'House, Road, Area, District'}
                rows={2}
              />
            </div>
          </div>

          {/* Payment Method */}
          <div className="space-y-3 pt-2 border-t border-stroke-subtle">
            <h4 className="text-sm font-bold uppercase tracking-wider text-content-secondary">
              {isBangla ? '৩. পেমেন্ট পদ্ধতি' : '3. Payment Method'}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer text-sm transition-all ${
                  paymentMethod === 'cash'
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-stroke-subtle hover:bg-app-elevated'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'cash'}
                  onChange={() => setPaymentMethod('cash')}
                  className="mt-0.5 accent-primary"
                />
                <div className="flex-1">
                  <div className="font-semibold flex items-center gap-1.5 text-content-primary">
                    <Wallet className="h-4 w-4 text-accent" aria-hidden="true" />
                    {isBangla ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery (COD)'}
                  </div>
                  <div className="text-sm text-content-secondary mt-0.5">
                    {isBangla ? 'পণ্য হাতে পেয়ে মূল্য পরিশোধ করুন' : 'Pay when you receive the package'}
                  </div>
                </div>
              </label>

              {canPayOnline && (
              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer text-sm transition-all ${
                  paymentMethod === 'card'
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-stroke-subtle hover:bg-app-elevated'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'card'}
                  onChange={() => setPaymentMethod('card')}
                  className="mt-0.5 accent-primary"
                />
                <div className="flex-1">
                  <div className="font-semibold flex items-center gap-1.5 text-content-primary">
                    <Smartphone className="h-4 w-4 text-accent" aria-hidden="true" />
                    {isBangla ? 'অনলাইন পেমেন্ট' : 'Online Payment'}
                  </div>
                  <div className="text-sm text-content-secondary mt-0.5">
                    {isBangla ? 'বিকাশ, নগদ, রকেট বা ডেবিট/ক্রেডিট কার্ড' : 'bKash, Nagad, Rocket, or Cards'}
                  </div>
                </div>
              </label>
              )}
            </div>
          </div>

          {/* Delivery Note */}
          <div>
            <label htmlFor="checkout-modal-4" className="text-sm font-medium text-content-primary block mb-1">
              {isBangla ? 'বিশেষ নোট / ডেলিভারি নির্দেশনা (ঐচ্ছিক)' : 'Delivery Notes (Optional)'}
            </label>
            <Input id="checkout-modal-4"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isBangla ? 'উদা: সন্ধ্যার পর ডেলিভারি দিন' : 'e.g. Please deliver after 5 PM'}
            />
          </div>

          {/* Summary */}
          <div className="bg-app-elevated rounded-xl p-3 border border-stroke-subtle text-sm space-y-1.5">
            <div className="flex justify-between text-content-secondary">
              <span>{isBangla ? `পণ্যসমূহ (${formatNumber(items.length, locale)}টি)` : `Items (${items.length})`}</span>
              <span>{formatCurrency(subtotal, locale)}</span>
            </div>
            <div className="flex justify-between text-content-secondary">
              <span>{isBangla ? 'ডেলিভারি ফি' : 'Delivery Fee'}</span>
              <span>{formatCurrency(deliveryFee, locale)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm text-content-primary border-t border-stroke-subtle pt-1.5">
              <span>{isBangla ? 'সর্বমোট' : 'Total Payable'}</span>
              <span className="text-primary">{formatCurrency(total, locale)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Button type="button" variant="ghost" size="md" onClick={onClose} className="flex-1">
              {isBangla ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              className="flex-1 gap-1.5"
            >
              <span>{isBangla ? 'অর্ডার নিশ্চিত করুন' : 'Place Order'} →</span>
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
