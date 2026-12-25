'use client';

import React from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { ArrowRight, Modal, Button, ShoppingBag, Trash2 } from '@pranora/ui';
import type { CartItem } from '@pranora/validation';
interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  const { isBangla, locale } = useLocale();

  const subtotal = items.reduce((acc, item) => {
    const price = item.product.sale_price ?? item.product.price;
    return acc + price * item.quantity;
  }, 0);

  const deliveryFee = items.length > 0 ? 60 : 0;
  const total = subtotal + deliveryFee;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isBangla ? 'শপিং কার্ট' : 'Shopping Cart'}
      variant="center"
      className="max-w-lg w-full"
    >
      <div className="flex flex-col max-h-[75vh]">
        {items.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-16 h-16 rounded-full bg-app-elevated flex items-center justify-center text-content-secondary">
              <ShoppingBag className="h-8 w-8" aria-hidden="true" />
            </div>
            <p className="font-medium text-base text-content-primary">
              {isBangla ? 'আপনার কার্ট খালি' : 'Your cart is empty'}
            </p>
            <p className="text-sm text-content-secondary max-w-xs">
              {isBangla
                ? 'পোষা প্রাণীর প্রিয় খাবার, ওষুধ ও খেলনা কার্টে যোগ করে অর্ডার করুন।'
                : 'Browse pet food, supplies, and accessories to add items to your cart.'}
            </p>
            <Button size="sm" variant="primary" onClick={onClose} className="mt-2">
              {isBangla ? 'শপিং শুরু করুন' : 'Start Shopping'}
            </Button>
          </div>
        ) : (
          <>
            {/* Items list */}
            <div className="flex-1 overflow-y-auto divide-y divide-stroke-subtle pr-1 -mr-1">
              {items.map((item) => {
                const prod = item.product;
                const unitPrice = prod.sale_price ?? prod.price;
                const title = isBangla ? prod.name_bn : prod.name_en;

                return (
                  <div key={prod.id} className="py-3 flex gap-3 items-center">
                    <img
                      src={prod.images[0] || '/images/no-pet-photo.svg'}
                      alt={title}
                      className="w-16 h-16 rounded-lg object-cover bg-app-elevated shrink-0"
                    />

                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-sm text-content-primary break-words">
                        {title}
                      </h4>
                      <div className="flex items-baseline gap-1 mt-0.5">
                        <span className="text-sm font-semibold text-primary">
                          {formatCurrency(unitPrice, locale)}
                        </span>
                        {prod.sale_price && (
                          <span className="text-sm line-through text-content-secondary">
                            {formatCurrency(prod.price, locale)}
                          </span>
                        )}
                      </div>

                      {/* Stepper controls */}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center border border-stroke-subtle rounded-md bg-app-elevated">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(prod.id, item.quantity - 1)}
                            disabled={item.quantity <= 1}
                            aria-label={isBangla ? 'একটি কমান' : 'One less'}
                            className="flex h-12 w-12 items-center justify-center text-content-secondary hover:text-content-primary disabled:opacity-40"
                          >
                            <span className="text-sm font-bold">−</span>
                          </button>
                          <span className="px-2 text-sm font-bold text-content-primary min-w-[24px] text-center">
                            {formatNumber(item.quantity, locale)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(prod.id, item.quantity + 1)}
                            disabled={item.quantity >= prod.stock}
                            aria-label={isBangla ? 'একটি বাড়ান' : 'One more'}
                            className="flex h-12 w-12 items-center justify-center text-content-secondary hover:text-content-primary disabled:opacity-40"
                          >
                            <span className="text-sm font-bold">+</span>
                          </button>
                        </div>

                        <span className="text-sm font-bold text-content-primary ml-auto">
                          {formatCurrency(unitPrice * item.quantity, locale)}
                        </span>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(prod.id)}
                          className="flex h-12 w-12 items-center justify-center rounded-full text-danger hover:bg-danger-soft"
                          aria-label={`${isBangla ? 'মুছে ফেলুন' : 'Remove item'}: ${title}`}
                          title={isBangla ? 'মুছে ফেলুন' : 'Remove item'}
                        >
                          <Trash2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Price breakdown and footer CTA */}
            <div className="mt-4 pt-4 border-t border-stroke-subtle flex flex-col gap-2">
              <div className="flex justify-between text-sm text-content-secondary">
                <span>{isBangla ? 'সাবটোটাল' : 'Subtotal'}</span>
                <span>{formatCurrency(subtotal, locale)}</span>
              </div>
              <div className="flex justify-between text-sm text-content-secondary">
                <span>{isBangla ? 'হোম ডেলিভারি ফি (ঢাকা)' : 'Home Delivery Fee (Dhaka)'}</span>
                <span>{formatCurrency(deliveryFee, locale)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-content-primary border-t border-stroke-subtle pt-2">
                <span>{isBangla ? 'সর্বমোট' : 'Total'}</span>
                <span className="text-primary">{formatCurrency(total, locale)}</span>
              </div>

              <div className="flex items-center gap-2 mt-3">
                <Button variant="ghost" size="md" onClick={onClose} className="flex-1">
                  {isBangla ? 'আরো পণ্য দেখুন' : 'Continue Shopping'}
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={onProceedToCheckout}
                  className="flex-1 gap-1.5"
                >
                  <span>{isBangla ? 'অর্ডার করুন' : 'Checkout'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
