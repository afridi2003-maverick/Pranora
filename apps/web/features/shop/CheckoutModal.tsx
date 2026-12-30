'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  deliveryAddress,
  deliveryArea,
  deliveryFee as feeFor,
  DISTRICTS,
  getSavedDelivery,
  GUEST_ORDER_MESSAGES,
  GuestOrderError,
  orderAdvance,
} from '@pranora/api';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Modal, Button, Input, CheckCircle2, Hourglass, Smartphone, Wallet } from '@pranora/ui';
import { rememberGuestOrder, useOnlinePayment } from '../../hooks/useOnlinePayment';
import { useSession } from '../../hooks/useSession';
import {
  bdPhoneRegex,
  GuestEmailSchema,
  normalizeBdPhoneInput,
  type CartItem,
  type CreateShopOrderInput,
  type OnlineMethod,
} from '@pranora/validation';
import { AdvanceSummary } from './AdvanceSummary';
import { DeliveryDetails, missingPlace, type Delivery } from './DeliveryDetails';
import { WalletPicker } from './WalletPicker';

interface CreatedOrder {
  id: string;
  code: string;
  total: number;
  advance: number;
  /** False when everything was to be paid online at once. */
  isAdvance: boolean;
  clientRef: string;
}

type Step = 'details' | 'payment';
const STEPS: Step[] = ['details', 'payment'];

const NO_DELIVERY: Delivery = { name: '', phone: '', divisionId: null, districtId: null, home: '' };

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  providerId: string;
  onConfirmOrder: (orderInput: CreateShopOrderInput, guestEmail?: string) => Promise<{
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

  const [step, setStep] = useState<Step>('details');
  const [delivery, setDelivery] = useState(NO_DELIVERY);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('cash');
  const [wallet, setWallet] = useState<OnlineMethod>('bkash');
  const [notes, setNotes] = useState('');
  const { supabase, user, isLive, needsSignIn: isGuest } = useSession();
  const { available, isOff, pay } = useOnlinePayment();
  const [email, setEmail] = useState('');
  // Without an account only the advance is paid online
  const canPayAll = available && !isGuest;
  // The same number is sent when an order is retried, so it cannot be placed twice.
  // Another shop means another order, which needs its own number.
  const orderRef = useRef<{ id: string; shop: string } | null>(null);

  // The address of the account, unless the person is already typing another one
  const userId = isLive ? user?.id : undefined;
  useEffect(() => {
    if (!isOpen || !userId) return;
    let active = true;
    getSavedDelivery(supabase, userId)
      .then(({ name, phone, districtId, home }) => {
        const divisionId = DISTRICTS.find((district) => district.id === districtId)?.divisionId ?? null;
        if (active) {
          setDelivery((now) =>
            now === NO_DELIVERY
              ? { name, phone, divisionId, districtId: divisionId && districtId, home }
              : now
          );
        }
      })
      .catch((err) => console.error('Could not load the saved address', err));
    return () => {
      active = false;
    };
  }, [isOpen, userId, supabase]);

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

  const { districtId } = delivery;
  const deliveryFee = districtId ? feeFor(districtId) : 0;
  const address = districtId ? deliveryAddress(delivery.home, districtId) : '';
  const total = subtotal + deliveryFee;
  const advance = orderAdvance(subtotal, deliveryFee);
  const paysOnline = canPayAll && paymentMethod === 'card';
  // No advance can be paid while the gateway is off, so everything is paid on delivery
  const paysAdvance = !paysOnline && !isOff;

  /** Leaves for the payment page. The order is already saved when this fails. */
  const payAdvance = async (order: CreatedOrder) => {
    setPayNotice(null);
    setIsSubmitting(true);
    try {
      await pay({ orderId: order.id, advance: true, ...(isGuest && { clientRef: order.clientRef }) }, wallet);
    } catch (payErr) {
      console.error('Advance could not be started', payErr);
      setPayNotice(t('services:shop.advance.payFailed'));
      setIsSubmitting(false);
    }
  };

  // A new step starts at its heading, also for a screen reader
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef<Step>(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  const goTo = (next: Step) => {
    setErrorMsg(null);
    setStep(next);
  };

  const missingDetail = () => {
    if (items.length === 0) return isBangla ? 'আপনার কার্ট খালি। আগে পণ্য যোগ করুন।' : 'Your cart is empty. Please add items first.';
    if (!delivery.name.trim()) return t('services:shop.nameNeeded');
    if (!bdPhoneRegex.test(normalizeBdPhoneInput(delivery.phone))) return t('common:errors.invalidPhone');
    const problem = missingPlace(delivery);
    if (problem) return t(problem);
    return isGuest && !GuestEmailSchema.safeParse(email).success ? t('services:shop.guest.emailNeeded') : null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const missing = missingDetail();
    if (missing) {
      setStep('details');
      setErrorMsg(missing);
      return;
    }
    if (step === 'details') {
      goTo('payment');
      return;
    }
    await placeOrder();
  };

  const placeOrder = async () => {
    let isLeaving = false;
    setIsSubmitting(true);
    try {
      const combinedNotes = [
        `Customer: ${delivery.name.trim()}`,
        notes.trim(),
      ]
        .filter(Boolean)
        .join(' | ');

      if (orderRef.current?.shop !== providerId) {
        orderRef.current = { id: crypto.randomUUID(), shop: providerId };
      }

      const orderPayload: CreateShopOrderInput = {
        provider_id: providerId,
        shipping_address: address,
        phone: normalizeBdPhoneInput(delivery.phone),
        items: items.map((it) => ({
          product_id: it.product.id,
          quantity: it.quantity,
        })),
        payment_method: paysOnline ? wallet : 'cash',
        delivery_fee: deliveryFee,
        notes: combinedNotes || undefined,
        client_ref: orderRef.current.id,
      };

      const result = await onConfirmOrder(
        orderPayload,
        isGuest ? GuestEmailSchema.parse(email) : undefined
      );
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
      } else if (paysOnline) {
        try {
          await pay({ orderId: order.id }, wallet);
        } catch (payErr) {
          console.error('Payment could not be started', payErr);
          setPayNotice(t('booking:online.orderSavedPayFailed'));
        }
      }
    } catch (err) {
      console.error('Order failed', err);
      if (err instanceof GuestOrderError) {
        setErrorMsg(t(GUEST_ORDER_MESSAGES[err.code]));
        return;
      }
      const outOfStock = err instanceof Error && /insufficient stock|not available/i.test(err.message);
      setErrorMsg(t(outOfStock ? 'services:shop.outOfStockNow' : 'services:shop.orderFailed'));
    } finally {
      // payAdvance keeps the button busy until the payment page opens
      if (!isLeaving) setIsSubmitting(false);
    }
  };

  const handleModalClose = () => {
    if (created) setStep('details');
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
              <span className="min-w-0 font-medium text-content-primary break-words text-right">{address}</span>
            </div>
          </div>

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
          {isGuest && <p className="text-base text-content-primary">{t('services:shop.guest.keepCode')}</p>}
          <Link
            href={
              isGuest
                ? `/${locale}/shop/track?code=${encodeURIComponent(created.code)}`
                : `/${locale}/shop/orders`
            }
            className="inline-flex min-h-[48px] items-center font-semibold text-accent underline"
          >
            {t('services:shop.track.open')}
          </Link>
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
          <div>
            <p className="text-base text-content-secondary">
              {t('services:shop.form.progress', {
                step: formatNumber(STEPS.indexOf(step) + 1, locale),
                total: formatNumber(STEPS.length, locale),
              })}
            </p>
            <h4 ref={headingRef} tabIndex={-1} className="text-lg font-bold text-content-primary focus:outline-none">
              {t(`services:shop.form.${step}`)}
            </h4>
          </div>

          {errorMsg && (
            <div role="alert" className="bg-danger-soft border border-danger-line text-danger text-base p-3 rounded-lg">
              {errorMsg}
            </div>
          )}

          {step === 'details' && (
            <DeliveryDetails
              value={delivery}
              onChange={setDelivery}
              email={isGuest ? { value: email, onChange: setEmail } : undefined}
            />
          )}

          {step === 'payment' && districtId && (
            <>
              <div className="rounded-xl border border-stroke-subtle bg-app-elevated p-3 text-base">
                <p className="font-semibold text-content-primary">{t('services:shop.form.deliverTo')}</p>
                <p className="break-words text-content-secondary">
                  {delivery.name}, {delivery.phone}
                </p>
                <p className="break-words text-content-secondary">{address}</p>
              </div>

              {/* Payment Method */}
              <div className="space-y-3 pt-2 border-t border-stroke-subtle">
                <h4 className="text-sm font-bold uppercase tracking-wider text-content-secondary">
                  {isBangla ? 'পেমেন্ট পদ্ধতি' : 'Payment Method'}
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
                        {t(isOff ? 'services:shop.advance.notNeeded' : 'services:shop.cashOnly')}
                      </div>
                    </div>
                  </label>

                  {canPayAll && (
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

              {!isOff && <WalletPicker value={wallet} onChange={setWallet} />}

              {/* Delivery Note */}
              <div>
                <label htmlFor="checkout-modal-4" className="text-sm font-medium text-content-primary block mb-1">
                  {isBangla ? 'বিশেষ নোট / ডেলিভারি নির্দেশনা (ঐচ্ছিক)' : 'Delivery Notes (Optional)'}
                </label>
                <Input id="checkout-modal-4"
                  maxLength={400}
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
                  <p className="text-base text-content-primary">{t(`services:shop.advance.${deliveryArea(districtId)}`)}</p>
                  <AdvanceSummary advance={advance} total={total} />
                  <p className="text-base text-content-secondary">{t('services:shop.advance.how')}</p>
                </section>
              )}
            </>
          )}

          <div className="flex items-center gap-2 pt-2">
            <Button type="button" variant="ghost" size="md" disabled={isSubmitting}
              onClick={() => (step === 'details' ? onClose() : goTo('details'))}
              className="flex-1"
            >
              {step === 'details' ? (isBangla ? 'বাতিল' : 'Cancel') : t('services:shop.form.back')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              className="flex-1 gap-1.5"
            >
              <span>
                {step === 'details'
                  ? t('services:shop.form.next')
                  : paysAdvance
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
