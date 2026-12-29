'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { getProducts } from '@pranora/api';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from '@pranora/ui';
import type { Product } from '@pranora/validation';
import { isPageOpen, useAppSettings } from '../hooks/useAppSettings';
import { useLiveData } from '../hooks/useLiveData';

const MAX_PRODUCTS = 12;
const SLIDE_EVERY_MS = 3500;
const CONTROL =
  'inline-flex h-12 w-12 items-center justify-center rounded-full border border-stroke-medium bg-app-card text-content-primary transition-colors hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus';

const wantsLessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Products on sale, sliding by one card at a time. Left out while no shop sells anything. */
export function HomeShopSlider() {
  const { t, locale, isBangla } = useLocale();
  const { feature_flags: flags } = useAppSettings('home');
  const [products, , { status }] = useLiveData<Product[]>(
    async (client) => (await getProducts(client, { inStockOnly: true })).slice(0, MAX_PRODUCTS),
    {
      empty: [],
      sample: async () => (await getProducts(null, { inStockOnly: true })).slice(0, MAX_PRODUCTS),
      requireAuth: false,
    }
  );

  const listRef = useRef<HTMLUListElement>(null);
  // Held while someone points at, touches or tabs through the cards
  const isHeld = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => setIsPlaying(!wantsLessMotion()), []);

  const slide = (direction: 1 | -1) => {
    const list = listRef.current;
    const card = list?.firstElementChild;
    if (!list || !card) return;
    const step = card.getBoundingClientRect().width + parseFloat(getComputedStyle(list).columnGap);
    const end = list.scrollWidth - list.clientWidth;
    // Past either end it starts again from the other
    let left = list.scrollLeft + direction * step;
    if (direction === 1 && list.scrollLeft >= end - 4) left = 0;
    if (direction === -1 && list.scrollLeft <= 4) left = end;
    list.scrollTo({ left, behavior: wantsLessMotion() ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    if (!isPlaying || products.length === 0) return;
    const timer = setInterval(() => {
      if (!isHeld.current && !document.hidden) slide(1);
    }, SLIDE_EVERY_MS);
    return () => clearInterval(timer);
  }, [isPlaying, products.length]);

  if (!isPageOpen('/shop', flags) || (status !== 'loading' && products.length === 0)) return null;

  const hold = () => {
    isHeld.current = true;
  };
  const release = () => {
    isHeld.current = false;
  };

  return (
    <section
      id="pranora-shop"
      aria-labelledby="pranora-shop-title"
      className="mx-auto max-w-[1280px] scroll-mt-24 space-y-6 px-4 pt-6 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="pranora-shop-title" className="section-title text-content-primary">
            {t('services:shop.home.title')}
          </h2>
          <p className="mt-2 text-base text-content-secondary">{t('services:shop.home.text')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => slide(-1)} aria-label={t('services:shop.home.previous')} className={CONTROL}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying((playing) => !playing)}
            aria-label={t(isPlaying ? 'services:shop.home.pause' : 'services:shop.home.play')}
            className={CONTROL}
          >
            {isPlaying ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => slide(1)} aria-label={t('services:shop.home.next')} className={CONTROL}>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul
        ref={listRef}
        aria-busy={status === 'loading'}
        onPointerEnter={hold}
        onPointerLeave={release}
        onPointerCancel={release}
        onFocus={hold}
        onBlur={release}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {status === 'loading'
          ? [0, 1, 2, 3].map((n) => (
              <li key={n} aria-hidden="true" className="h-80 w-60 shrink-0 animate-pulse rounded-[20px] bg-app-elevated sm:w-72" />
            ))
          : products.map((product) => {
              const price = product.sale_price ?? product.price;
              return (
                <li key={product.id} className="w-60 shrink-0 snap-start sm:w-72">
                  <Link
                    href={`/${locale}/shop`}
                    className="group flex h-full flex-col overflow-hidden rounded-[20px] border border-stroke-subtle bg-app-card transition-colors hover:border-stroke-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stroke-focus"
                  >
                    <img
                      src={product.images[0] || '/images/no-pet-photo.svg'}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full bg-app-elevated object-cover"
                    />
                    <span className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <span className="line-clamp-2 text-base font-semibold text-content-primary">
                        {isBangla ? product.name_bn : product.name_en}
                      </span>
                      <span className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-accent">{formatCurrency(price, locale)}</span>
                        {price < product.price && (
                          <span className="text-sm text-content-secondary line-through">
                            {formatCurrency(product.price, locale)}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
      </ul>

      <Link
        href={`/${locale}/shop`}
        className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-btn-primary px-6 text-base font-semibold text-btn-primary-text transition-opacity hover:opacity-90"
      >
        {t('services:shop.home.all')}
        <ArrowUpRight className="arrow-nudge h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
