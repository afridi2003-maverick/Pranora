'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import {
  Card,
  Chip,
  BookOpen,
  Car,
  GraduationCap,
  HeartHandshake,
  Hotel,
  HousePlus,
  LifeBuoy,
  PawPrint,
  Scissors,
  ShoppingBag,
  Siren,
  Stethoscope,
  Syringe,
  Tractor,
  Video,
  type LucideIcon,
} from '@pranora/ui';
import { listServiceCategories } from '@pranora/api';
import { isPageOpen, useAppSettings } from '../../hooks/useAppSettings';
import { useSession } from '../../hooks/useSession';
import { useTileMotion } from './useTileMotion';

export interface CategoryItem {
  slug: string;
  icon: LucideIcon;
  /** The small movement its icon makes, see .tile-icon in globals.css */
  move: 'beat' | 'push' | 'shake' | 'turn' | 'hop' | 'snip' | 'drive' | 'swing' | 'toss';
  isMvp: boolean;
  navigateTo: string;
}

export const CATEGORIES: CategoryItem[] = [
  { slug: 'vet', icon: Stethoscope, move: 'beat', isMvp: true, navigateTo: '/map' },
  { slug: 'vaccination', icon: Syringe, move: 'push', isMvp: true, navigateTo: '/vaccination' },
  { slug: 'emergency', icon: Siren, move: 'shake', isMvp: true, navigateTo: '/emergency' },
  { slug: 'rescue', icon: LifeBuoy, move: 'turn', isMvp: true, navigateTo: '/rescue/report' },
  { slug: 'adoption', icon: HeartHandshake, move: 'beat', isMvp: true, navigateTo: '/adoption' },
  { slug: 'tips', icon: BookOpen, move: 'hop', isMvp: true, navigateTo: '/tips' },
  { slug: 'grooming', icon: Scissors, move: 'snip', isMvp: true, navigateTo: '/services/grooming' },
  { slug: 'boarding', icon: Hotel, move: 'hop', isMvp: true, navigateTo: '/services/boarding' },
  {
    slug: 'home_visit',
    icon: HousePlus,
    move: 'hop',
    isMvp: true,
    navigateTo: '/services/home-visit',
  },
  {
    slug: 'livestock',
    icon: Tractor,
    move: 'drive',
    isMvp: true,
    navigateTo: '/services/livestock',
  },
  { slug: 'online_consult', icon: Video, move: 'beat', isMvp: true, navigateTo: '/online-consult' },
  { slug: 'pet_shop', icon: ShoppingBag, move: 'swing', isMvp: true, navigateTo: '/shop' },
  { slug: 'training', icon: GraduationCap, move: 'toss', isMvp: true, navigateTo: '/training' },
  { slug: 'sitting', icon: PawPrint, move: 'swing', isMvp: true, navigateTo: '/sitting' },
  { slug: 'taxi', icon: Car, move: 'drive', isMvp: true, navigateTo: '/pet-taxi' },
];

/**
 * How many tiles share the row of this tile, with at most `columns` in one.
 * Rows differ by one tile at most, so the last one is never left half empty.
 */
function tilesInRow(index: number, count: number, columns: number): number {
  const rows = Math.ceil(count / columns);
  const small = Math.floor(count / rows);
  const largeRows = count % rows;
  return index < largeRows * (small + 1) ? small + 1 : small;
}

// One pixel less than its share, so rounding never pushes a tile to the next row; `grow` fills it
const TILE_WIDTH =
  'grow basis-[calc((100%_-_(var(--n)_-_1)_*_var(--gap))_/_var(--n)_-_1px)] [--n:var(--n2)] sm:[--n:var(--n3)] md:[--n:var(--n4)] lg:[--n:var(--n5)]';

export function ServiceGrid() {
  const { t, locale } = useLocale();
  const { supabase, isConfigured } = useSession();
  const [listed, setCategories] = useState<CategoryItem[]>(CATEGORIES);
  const { feature_flags: flags } = useAppSettings('services');
  const categories = listed.filter((c) => !c.navigateTo || isPageOpen(c.navigateTo, flags));
  const gridRef = useRef<HTMLDivElement>(null);
  useTileMotion(gridRef, categories.length);

  useEffect(() => {
    if (!isConfigured) return;
    let active = true;
    listServiceCategories(supabase)
      .then((res) => {
        if (!active || res.error || res.data.length === 0) return;
        const activeSlugs = new Set(res.data.map((c) => c.slug));
        const matched = CATEGORIES.filter((c) => activeSlugs.has(c.slug));
        if (matched.length > 0) setCategories(matched);
      })
      .catch((err) => console.error('Could not load service categories', err));
    return () => {
      active = false;
    };
  }, [isConfigured, supabase]);

  const getCategoryName = (slug: string): string => {
    if (slug === 'tips') {
      return t('services:tips.title') || 'পরামর্শ ও নিবন্ধ';
    }
    const key = `services:categories.${slug}`;
    const name = t(key as Parameters<typeof t>[0]);
    return name || slug;
  };

  return (
    <div className="w-full">
      <div className="text-center mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-content-primary mb-2">
          {t('services:catalog.title')}
        </h1>
        <p className="text-content-secondary text-sm sm:text-base max-w-xl mx-auto">
          {t('services:catalog.subtitle')}
        </p>
      </div>

      <div ref={gridRef} className="flex flex-wrap gap-[--gap] [--gap:1rem] sm:[--gap:1.5rem]">
        {categories.map((cat, index) => {
          const Icon = cat.icon;
          const style = {
            '--i': index,
            '--n2': tilesInRow(index, categories.length, 2),
            '--n3': tilesInRow(index, categories.length, 3),
            '--n4': tilesInRow(index, categories.length, 4),
            '--n5': tilesInRow(index, categories.length, 5),
          } as React.CSSProperties;
          const name = getCategoryName(cat.slug);

          if (cat.isMvp) {
            return (
              <Link
                key={cat.slug}
                href={`/${locale}${cat.navigateTo}`}
                style={style}
                className={`${TILE_WIDTH} tile-in block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
              >
                <Card
                  isInteractive
                  className="tile h-full flex flex-col items-center justify-center p-5 text-center bg-app-card border border-stroke-subtle hover:border-stroke-active hover:shadow-md transition-all group"
                >
                  <span
                    aria-hidden="true"
                    className={`mb-3 inline-flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl ${
                      cat.slug === 'emergency'
                        ? 'bg-danger-soft text-danger'
                        : 'bg-app-tinted text-accent'
                    }`}
                  >
                    <Icon className="tile-icon h-7 w-7" data-move={cat.move} strokeWidth={1.8} />
                  </span>
                  <span className="font-semibold text-content-primary text-sm sm:text-base mb-2">
                    {name}
                  </span>
                  <Chip
                    variant="status"
                    statusType="completed"
                    label={t('services:phase.mvp')}
                    className="text-xs"
                  />
                </Card>
              </Link>
            );
          }

          return (
            <Card
              key={cat.slug}
              style={style}
              className={`${TILE_WIDTH} flex flex-col items-center justify-center p-5 text-center bg-app-elevated border border-dashed border-stroke-subtle opacity-60 cursor-not-allowed select-none`}
            >
              <Icon className="mb-3 h-9 w-9 opacity-70" strokeWidth={1.8} aria-hidden="true" />
              <span className="font-medium text-content-secondary text-sm sm:text-base mb-2">
                {name}
              </span>
              <Chip
                variant="status"
                statusType="neutral"
                label={t('services:comingSoon')}
                className="text-xs"
              />
            </Card>
          );
        })}
      </div>
    </div>
  );
}
