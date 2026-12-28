'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { GUEST_ORDER_MESSAGES, GuestOrderError, orderAdvance } from '@pranora/api';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Modal, Button, Input, Textarea, CheckCircle2, Hourglass, Smartphone, Truck, Wallet } from '@pranora/ui';
import { rememberGuestOrder, useOnlinePayment } from '../../hooks/useOnlinePayment';
import { useSession } from '../../hooks/useSession';
import { loginHref } from '../../lib/auth-redirect';
import {
  bdPhoneRegex,
  GuestOrderProofSchema,
  normalizeBdPhoneInput,
  type CartItem,
  type CreateShopOrderInput,
  type GuestOrderProof,
} from '@pranora/validation';
import { AdvanceSummary } from './AdvanceSummary';
import { EmailCheck } from './EmailCheck';

interface CreatedOrder {
  id: string;
  code: string;
  total: number;
  advance: number;
  /** False when everything was to be paid online at once. */
  isAdvance: boolean;
  clientRef: string;
}

const NO_PROOF: GuestOrderProof = { email: '', code: '', token: '' };

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  providerId: string;
  onConfirmOrder: (orderInput: CreateShopOrderInput, proof?: GuestOrderProof) => Promise<{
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
  const { needsSignIn: isGuest, isLive } = useSession();
  const { available, isOff, pay } = useOnlinePayment();
  const [proof, setProof] = useState(NO_PROOF);
  // Without an account only the advance is paid online
  const canPayOnline = available && !isGuest;
  // The same number is sent when an order is retried, so it cannot be placed twice.
  // Another shop means another order, which needs its own number.
  const orderRef = useRef<{ id: string; shop: string } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payNotice, setPayNotice] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedOrder | null>(null);
  // A demo sends nothing, so nothing waits there
  const isAwaitingAdvance = isLive && created?.isAdvance === true;

  const subtotal = items.reduce((acc, item) => {
    const price = item.product.sale_price ?? item.product.price;
    return acc + price * item.quantity;
  }, 0);

  const deliveryFee = deliveryArea === 'dhaka' ? 60 : 120;
  const total = subtotal + deliveryFee;
  const advance = orderAdvance(subtotal, deliveryFee);
  const paysAdvance = isGuest || paymentMethod === 'cash';

  /** Leaves for the payment page. The order is already saved when this fails. */
  const payAdvance = async (order: CreatedOrder) => {
    setPayNotice(null);
    setIsSubmitting(true);
    try {
      await pay({ orderId: order.id, advance: true, ...(isGuest && { clientRef: order.clientRef }) }, 'card');
    } catch (payErr) {
      console.error('Advance could not be started', payErr);
      setPayNotice(t('services:shop.advance.payFailed'));
      setIsSubmitting(false);
    }
  };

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

    const checkedProof = GuestOrderProofSchema.safeParse(proof);
    if (isGuest && !checkedProof.success) {
      setErrorMsg(t('services:shop.guest.codeNeeded'));
      return;
    }

    let isLeaving = false;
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

      const result = await onConfirmOrder(orderPayload, isGuest ? checkedProof.data : undefined);
      const order: CreatedOrder = {
        id: result.order_id,
        code: result.order_code,
        total: Number(result.total),
        // The database works out the real amount from the same total
        advance: orderAdvance(Number(result.total) - deliveryFee, deliveryFee),
        isAdvance: paysAdvance,
        clientRef: orderRef.current.id,
      };
      if (isGuest) rememberGuestOrder(order.id, order.clientRef);
      setCreated(order);
      orderRef.current = null;
      onOrderSuccess(order.code);
      if (isLive && paysAdvance) {
        isLeaving = true;
        await payAdvance(order);
      } else if (canPayOnline) {
        try {
          await pay({ orderId: order.id }, 'card');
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
      // payAdvance keeps the button busy until the payment page opens
      if (!isLeaving) setIsSubmitting(false);
    }
  };

  const handleModalClose = () => {
    setCreated(null);
    setPayNotice(null);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      title={
        created
          ? isAwaitingAdvance
            ? t('services:shop.advance.waitingTitle')
            : isBangla ? 'অর্ডার সফল হয়েছে!' : 'Order Successful!'
          : isBangla ? 'চেকআউট ও পেমেন্ট' : 'Checkout & Payment'
      }
      variant="center"
      className="max-w-xl w-full"
    >
      {created ? (
        <div className="py-6 flex flex-col items-center text-center gap-4">
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center ${
              isAwaitingAdvance ? 'bg-warning-soft text-warning' : 'bg-app-tinted text-accent'
            }`}
          >
            {isAwaitingAdvance ? (
              <Hourglass className="h-8 w-8" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-1">
            <p className="text-base text-content-secondary">
              {isBangla ? 'অর্ডার নম্বর:' : 'Order number:'}{' '}
              <span className="font-mono font-bold text-accent">{created.code}</span>
            </p>
            {isAwaitingAdvance && (
              <p className="text-base text-content-primary">{t('services:shop.advance.waiting')}</p>
            )}
          </div>

          <div className="bg-app-elevated border border-stroke-subtle rounded-xl p-4 w-full text-left text-base space-y-1.5">
            <div className="flex justify-between gap-3">
              <span className="text-content-secondary">{isBangla ? 'সর্বমোট:' : 'Total:'}</span>
              <span className="font-bold text-content-primary">{formatCurrency(created.total, locale)}</span>
            </div>
            {created.isAdvance && <AdvanceSummary advance={created.advance} total={created.total} />}
            <div className="flex justify-between gap-3">
              <span className="shrink-0 text-content-secondary">{isBangla ? 'ডেলিভারি ঠিকানা:' : 'Delivery Address:'}</span>
              <span className="min-w-0 font-medium text-content-primary break-words text-right">{shippingAddress}</span>
            </div>
          </div>

          {isGuest && <p className="text-base text-content-primary">{t('services:shop.guest.keepCode')}</p>}
          {!isLive && <p className="text-base text-content-secondary">{t('services:shop.advance.demo')}</p>}
          {payNotice && (
            <p role="alert" className="text-base text-danger">
              {payNotice}
            </p>
          )}

          {isAwaitingAdvance && (
            <Button size="md" isLoading={isSubmitting} onClick={() => void payAdvance(created)} className="w-full">
              {t('services:shop.advance.pay', { amount: formatCurrency(created.advance, locale) })}
            </Button>
          )}
          <Button
            variant={isAwaitingAdvance ? 'ghost' : 'primary'}
            size="md"
            onClick={handleModalClose}
            className="w-full"
          >
            {isBangla ? 'বন্ধ করুন' : 'Close'}
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {errorMsg && (
            <div role="alert" className="bg-danger-soft border border-danger-line text-danger text-sm p-3 rounded-lg">
              {errorMsg}
            </div>
          )}

          {isOff && (
            <p role="alert" className="rounded-lg border border-warning-line bg-warning-soft p-3 text-base text-warning">
              {t('services:shop.advance.shopOff')}
            </p>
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

          {isGuest && <EmailCheck value={proof} onChange={setProof} />}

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
                    {t('services:shop.cashOnly')}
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

          {paysAdvance && (
            <section className="space-y-2 rounded-xl border border-stroke-active bg-app-tinted p-3">
              <h4 className="text-base font-bold text-content-primary">{t('services:shop.advance.title')}</h4>
              <p className="text-base text-content-primary">{t(`services:shop.advance.${deliveryArea}`)}</p>
              <AdvanceSummary advance={advance} total={total} />
              <p className="text-base text-content-secondary">{t('services:shop.advance.how')}</p>
            </section>
          )}

          <div className="flex items-center gap-2 pt-2">
            <Button type="button" variant="ghost" size="md" onClick={onClose} className="flex-1">
              {isBangla ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              disabled={isOff}
              className="flex-1 gap-1.5"
            >
              <span>
                {paysAdvance
                  ? t('services:shop.advance.submit', { amount: formatCurrency(advance, locale) })
                  : isBangla ? 'অর্ডার নিশ্চিত করুন' : 'Place Order'}
              </span>
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
