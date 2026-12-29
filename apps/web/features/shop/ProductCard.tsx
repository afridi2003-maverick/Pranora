'use client';

import React from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { AlertTriangle, Button, Card, CheckCircle2, ShoppingCart } from '@pranora/ui';
import type { Product } from '@pranora/validation';

/** Stands where the buy button would be. */
export function SampleLabel() {
  const { t } = useLocale();
  return (
    <span className="rounded-full border border-stroke-medium bg-app-elevated px-3 py-1 text-sm font-semibold text-content-secondary">
      {t('services:shop.sample')}
    </span>
  );
}

interface ProductCardProps {
  product: Product;
  shopName?: string;
  /** Left out for an example product, which cannot be bought. */
  onAddToCart?: (product: Product) => void;
  onOpen: (product: Product) => void;
  cartQuantity?: number;
}

export function ProductCard({
  product,
  shopName,
  onAddToCart,
  onOpen,
  cartQuantity = 0,
}: ProductCardProps) {
  const { t, isBangla, locale } = useLocale();

  const title = isBangla ? product.name_bn : product.name_en;
  const description = isBangla
    ? product.description_bn || product.description_en
    : product.description_en || product.description_bn;

  const currentPrice = product.sale_price ?? product.price;
  const hasDiscount =
    product.sale_price !== null &&
    product.sale_price !== undefined &&
    product.sale_price < product.price;
  const discountPercent = hasDiscount
    ? Math.round(((product.price - product.sale_price!) / product.price) * 100)
    : 0;

  const categoryLabels: Record<string, { bn: string; en: string }> = {
    food: { bn: 'খাবার', en: 'Food' },
    medicine: { bn: 'ওষুধ', en: 'Medicine' },
    accessories: { bn: 'এক্সেসরিজ', en: 'Accessories' },
    toys: { bn: 'খেলনা', en: 'Toys' },
    hygiene: { bn: 'পরিচ্ছন্নতা', en: 'Hygiene' },
  };

  const isOutOfStock = product.stock <= 0;

  return (
    <Card className="relative flex flex-col h-full overflow-hidden border border-stroke-subtle hover:shadow-md transition-shadow duration-200">
      {/* Image container */}
      <div className="relative aspect-square w-full bg-app-elevated overflow-hidden">
        <img
          src={product.images[0] || '/images/no-pet-photo.svg'}
          alt={title}
          className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
        />

        {/* Badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5 items-start">
          {hasDiscount && (
            <span className="border border-stroke-medium bg-app-tinted text-accent text-sm font-bold px-2 py-0.5 rounded-full shadow-sm">
              {isBangla
                ? `${formatNumber(discountPercent, locale)}% ছাড়`
                : `${formatNumber(discountPercent, locale)}% OFF`}
            </span>
          )}
          {product.requires_prescription && (
            <span className="bg-warning-solid text-white text-sm font-medium px-2 py-0.5 rounded shadow-sm flex items-center gap-1">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              {isBangla ? 'প্রেসক্রিপশন আবশ্যক' : 'Rx Required'}
            </span>
          )}
        </div>

        {/* Category Pill */}
        <div className="absolute bottom-2.5 left-2.5">
          <span className="bg-black/60 backdrop-blur-sm text-white text-sm font-medium px-2 py-0.5 rounded-md">
            {isBangla ? categoryLabels[product.category]?.bn : categoryLabels[product.category]?.en}
          </span>
        </div>
      </div>

      {/* Body content */}
      <div className="flex flex-col flex-1 p-4 gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-content-secondary">
          {product.species.map((sp) => (
            <span key={sp} className="bg-app-elevated px-1.5 py-0.5 rounded">
              {t(`pets:species.${sp}`)}
            </span>
          ))}
          <span className="ml-auto text-sm flex items-center gap-1">
            {!onAddToCart ? null : !isOutOfStock ? (
              <span className="text-accent font-medium flex items-center gap-0.5">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {isBangla ? 'স্টকে আছে' : 'In Stock'}
              </span>
            ) : (
              <span className="text-warning font-medium">
                {isBangla ? 'স্টক শেষ' : 'Out of Stock'}
              </span>
            )}
          </span>
        </div>

        <h3 className="font-semibold text-base line-clamp-1 text-content-primary" title={title}>
          {/* Covers the whole card, so a click anywhere but on the buy button opens the details */}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => onOpen(product)}
            className="cursor-pointer text-left hover:text-accent after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary"
          >
            {title}
          </button>
        </h3>

        {shopName && (
          <p className="text-sm text-content-secondary">
            {t('services:shop.soldBy', { shop: shopName })}
          </p>
        )}

        {description && (
          <p className="text-sm text-content-secondary line-clamp-2 leading-relaxed">
            {description}
          </p>
        )}

        {/* Price & CTA section */}
        <div className="mt-auto pt-3 border-t border-stroke-subtle flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col">
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-primary">
                {formatCurrency(currentPrice, locale)}
              </span>
              {hasDiscount && (
                <span className="text-sm line-through text-content-secondary">
                  {formatCurrency(product.price, locale)}
                </span>
              )}
            </div>
          </div>

          {onAddToCart ? (
            <Button
              size="sm"
              variant={cartQuantity > 0 ? 'secondary' : 'primary'}
              disabled={cartQuantity >= product.stock}
              onClick={() => onAddToCart(product)}
              className="relative z-10 gap-1.5"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              {cartQuantity > 0 ? (
                <span>
                  {isBangla
                    ? `কার্টে (${formatNumber(cartQuantity, locale)})`
                    : `In Cart (${formatNumber(cartQuantity, locale)})`}
                </span>
              ) : (
                <span>{isBangla ? 'কিনুন' : 'Add'}</span>
              )}
            </Button>
          ) : (
            <SampleLabel />
          )}
        </div>
      </div>
    </Card>
  );
}
