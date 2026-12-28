'use client';

import React, { useState } from 'react';
import { LOW_STOCK_AT } from '@pranora/api';
import { formatCurrency, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import { AlertTriangle, Button, Modal, ShoppingCart } from '@pranora/ui';
import type { Product } from '@pranora/validation';
import { SampleLabel } from './ProductCard';

interface ProductDetailsProps {
  product: Product;
  shopName: string;
  cartQuantity: number;
  /** Left out for an example product, which cannot be bought. */
  onAddToCart?: (product: Product) => void;
  onClose: () => void;
}

/** Everything about one product, opened from its card. */
export function ProductDetails({
  product,
  shopName,
  cartQuantity,
  onAddToCart,
  onClose,
}: ProductDetailsProps) {
  const { t, locale } = useLocale();
  const [photo, setPhoto] = useState(0);

  const row = product as Record<string, unknown>;
  const name = pickLocale(row, 'name', locale);
  const description = pickLocale(row, 'description', locale);
  const price = product.sale_price ?? product.price;
  const isOut = product.stock <= 0;
  const stock = isOut
    ? t('services:shop.outOfStock')
    : product.stock <= LOW_STOCK_AT
      ? t('services:shop.fewLeft', { count: formatNumber(product.stock, locale) })
      : t('services:shop.inStock');

  const facts = [
    {
      label: t('services:shop.animal'),
      value: product.species.map((s) => t(`pets:species.${s}`)).join(', '),
    },
    { label: t('services:shop.kind'), value: t(`services:shop.category.${product.category}`) },
    ...(onAddToCart ? [{ label: t('services:shop.stock'), value: stock }] : []),
    ...(shopName ? [{ label: t('services:shop.seller'), value: shopName }] : []),
  ];

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={name}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-xl font-bold text-accent">{formatCurrency(price, locale)}</span>
            {price < product.price && (
              <span className="text-base text-content-secondary line-through">
                {formatCurrency(product.price, locale)}
              </span>
            )}
          </p>
          {onAddToCart ? (
            <Button
              variant={cartQuantity > 0 ? 'secondary' : 'primary'}
              disabled={cartQuantity >= product.stock}
              onClick={() => onAddToCart(product)}
              className="gap-2"
            >
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              {cartQuantity > 0
                ? t('services:shop.inCart', { count: formatNumber(cartQuantity, locale) })
                : t('services:shop.addToCart')}
            </Button>
          ) : (
            <SampleLabel />
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <img
          src={product.images[photo] || '/images/no-pet-photo.svg'}
          alt={name}
          className="aspect-[4/3] w-full rounded-xl bg-app-elevated object-cover"
        />
        {product.images.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {product.images.map((image, index) => (
              <button
                key={image}
                type="button"
                aria-label={t('services:shop.photo', { number: formatNumber(index + 1, locale) })}
                aria-pressed={index === photo}
                onClick={() => setPhoto(index)}
                className={`h-14 w-14 overflow-hidden rounded-lg border-2 ${
                  index === photo ? 'border-stroke-active' : 'border-stroke-subtle'
                }`}
              >
                <img src={image} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        {product.requires_prescription && (
          <p className="flex items-start gap-2 text-base text-warning">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            {t('services:shop.needsPrescription')}
          </p>
        )}
        {description && (
          <p className="whitespace-pre-line text-base leading-relaxed text-content-primary">
            {description}
          </p>
        )}
        <dl className="divide-y divide-stroke-subtle border-y border-stroke-subtle">
          {facts.map((fact) => (
            <div key={fact.label} className="flex justify-between gap-4 py-2.5 text-base">
              <dt className="text-content-secondary">{fact.label}</dt>
              <dd className="text-right font-medium text-content-primary">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}
