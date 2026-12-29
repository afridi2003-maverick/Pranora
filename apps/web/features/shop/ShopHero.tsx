'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Bone, Droplets, Package, Pill, ShieldCheck, Tag, Truck, UserPlus, Volleyball, Wallet } from '@pranora/ui';
import type { ProductCategory } from '@pranora/validation';
import { useSession } from '../../hooks/useSession';

const LINK =
  'inline-flex min-h-[48px] items-center gap-2 rounded-full px-5 text-base font-semibold transition-colors';

/** Food is what most people come for, so its box is the largest. */
const TILES: ReadonlyArray<{ category: ProductCategory; Icon: typeof Bone }> = [
  { category: 'food', Icon: Bone },
  { category: 'medicine', Icon: Pill },
  { category: 'toys', Icon: Volleyball },
  { category: 'accessories', Icon: Tag },
  { category: 'hygiene', Icon: Droplets },
];

const PROMISES = [
  { key: 'delivery', Icon: Truck },
  { key: 'genuine', Icon: ShieldCheck },
  { key: 'payment', Icon: Wallet },
] as const;

/** The top of the shop. Each coloured box shows the products of its category. */
export function ShopHero({ onChoose }: { onChoose: (category: ProductCategory) => void }) {
  const { t, locale } = useLocale();
  const { needsSignIn } = useSession();
  const text = (key: string) => t(`services:shop.hero.${key}`);

  return (
    <section className="space-y-8">
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="space-y-4">
          <h1 className="text-3xl font-extrabold leading-snug text-content-primary sm:text-4xl sm:leading-snug">
            {text('title')}
          </h1>
          <p className="max-w-prose text-base leading-relaxed text-content-secondary">{text('text')}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            {needsSignIn && (
              <Link
                href={`/${locale}/shop/signup`}
                className={`${LINK} bg-btn-primary text-btn-primary-text hover:opacity-90`}
              >
                <UserPlus className="h-5 w-5" aria-hidden="true" />
                {text('signup')}
              </Link>
            )}
            <Link
              href={`/${locale}/shop/orders`}
              className={`${LINK} border border-stroke-medium bg-app-elevated text-content-primary hover:bg-app-card`}
            >
              <Package className="h-5 w-5" aria-hidden="true" />
              {text('track')}
            </Link>
          </div>
        </div>

        <div role="group" aria-label={text('categories')} className="grid auto-rows-[112px] grid-cols-3 gap-3 sm:auto-rows-[136px]">
          {TILES.map(({ category, Icon }, index) => (
            <button
              key={category}
              type="button"
              onClick={() => onChoose(category)}
              style={{ '--i': index } as React.CSSProperties}
              className={`shop-tile group flex flex-col items-start justify-between rounded-2xl p-3 text-left font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:p-4 ${
                index === 0 ? 'row-span-2 text-xl sm:text-2xl' : 'text-sm sm:text-base'
              }`}
            >
              <Icon
                className={`transition-transform duration-300 motion-safe:group-hover:-rotate-12 motion-safe:group-hover:scale-110 ${
                  index === 0 ? 'h-16 w-16 sm:h-24 sm:w-24' : 'h-8 w-8 sm:h-10 sm:w-10'
                }`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
              {t(`services:shop.category.${category}`)}
            </button>
          ))}
        </div>
      </div>

      <ul className="flex flex-col gap-3 border-y border-stroke-subtle py-4 text-base text-content-secondary sm:flex-row sm:flex-wrap sm:justify-between">
        {PROMISES.map(({ key, Icon }) => (
          <li key={key} className="flex items-center gap-2">
            <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            {text(key)}
          </li>
        ))}
      </ul>
    </section>
  );
}
