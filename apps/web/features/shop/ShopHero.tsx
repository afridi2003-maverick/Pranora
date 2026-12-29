'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Package, ShieldCheck, ShoppingBag, Truck, UserPlus, Wallet } from '@pranora/ui';
import { useSession } from '../../hooks/useSession';

const LINK =
  'inline-flex min-h-[48px] items-center gap-2 rounded-full px-5 text-base font-semibold transition-colors';

const PROMISES = [
  { key: 'delivery', Icon: Truck },
  { key: 'genuine', Icon: ShieldCheck },
  { key: 'payment', Icon: Wallet },
] as const;

/** The top of the shop. Its colours move slowly, and stand still for people who prefer less motion. */
export function ShopHero() {
  const { t, locale } = useLocale();
  const { needsSignIn } = useSession();
  const text = (key: string) => t(`services:shop.hero.${key}`);

  return (
    <section className="shop-hero relative isolate overflow-hidden rounded-3xl p-6 text-white shadow-md sm:p-10">
      <div className="max-w-xl space-y-4">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold">
          <ShoppingBag className="h-5 w-5 shrink-0" aria-hidden="true" />
          {t('services:shop.home.title')}
        </p>
        <h1 className="text-2xl font-extrabold leading-snug sm:text-4xl sm:leading-snug">{text('title')}</h1>
        <p className="text-base leading-relaxed">{text('text')}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          {needsSignIn && (
            <Link href={`/${locale}/shop/signup`} className={`${LINK} bg-white text-green-ink hover:bg-white/90`}>
              <UserPlus className="h-5 w-5" aria-hidden="true" />
              {text('signup')}
            </Link>
          )}
          <Link
            href={`/${locale}/shop/orders`}
            className={`${LINK} border border-white/60 bg-white/10 text-white hover:bg-white/20`}
          >
            <Package className="h-5 w-5" aria-hidden="true" />
            {text('track')}
          </Link>
        </div>
      </div>
      <ul className="mt-8 grid grid-cols-1 gap-3 border-t border-white/30 pt-6 text-base sm:grid-cols-3">
        {PROMISES.map(({ key, Icon }) => (
          <li key={key} className="flex items-center gap-2">
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            {text(key)}
          </li>
        ))}
      </ul>
    </section>
  );
}
