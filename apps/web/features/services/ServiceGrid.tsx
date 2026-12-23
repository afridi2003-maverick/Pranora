'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Card, Chip } from '@pranora/ui';
import { listServiceCategories } from '@pranora/api';
import { useSession } from '../../hooks/useSession';

export interface CategoryItem {
  slug: string;
  icon: string;
  isMvp: boolean;
  navigateTo: string | null;
}

export const CATEGORIES: CategoryItem[] = [
  { slug: 'vet',            icon: '🩺', isMvp: true,  navigateTo: '/map' },
  { slug: 'vaccination',    icon: '💉', isMvp: true,  navigateTo: '/vaccination' },
  { slug: 'emergency',      icon: '🚨', isMvp: true,  navigateTo: '/emergency' },
  { slug: 'rescue',         icon: '🛟', isMvp: true,  navigateTo: '/rescue/report' },
  { slug: 'adoption',       icon: '🏠', isMvp: true,  navigateTo: '/adoption' },
  { slug: 'tips',           icon: '📚', isMvp: true,  navigateTo: '/tips' },
  { slug: 'grooming',       icon: '✂️', isMvp: true,  navigateTo: '/services/grooming' },
  { slug: 'boarding',       icon: '🏨', isMvp: true,  navigateTo: '/services/boarding' },
  { slug: 'home_visit',     icon: '🏡', isMvp: true,  navigateTo: '/services/home-visit' },
  { slug: 'livestock',      icon: '🐄', isMvp: true,  navigateTo: '/services/livestock' },
  { slug: 'online_consult', icon: '💻', isMvp: true,  navigateTo: '/online-consult' },
  { slug: 'pet_shop',       icon: '🛒', isMvp: true,  navigateTo: '/shop' },
  { slug: 'training',       icon: '🎓', isMvp: true,  navigateTo: '/training' },
  { slug: 'sitting',        icon: '🐾', isMvp: true,  navigateTo: '/sitting' },
  { slug: 'taxi',           icon: '🚗', isMvp: true,  navigateTo: '/pet-taxi' },
];

export function ServiceGrid() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { supabase, isConfigured } = useSession();
  const [categories, setCategories] = useState<CategoryItem[]>(CATEGORIES);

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

  const handleNavigate = (path: string | null) => {
    if (!path) return;
    router.push(`/${locale}${path}`);
  };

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

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
        {categories.map((cat) => {
          const name = getCategoryName(cat.slug);

          if (cat.isMvp) {
            return (
              <Card
                key={cat.slug}
                isInteractive
                onClick={() => handleNavigate(cat.navigateTo)}
                className="flex flex-col items-center justify-center p-5 text-center bg-app-card border border-stroke-subtle hover:border-stroke-active hover:shadow-md transition-all group"
              >
                <span className="text-4xl mb-3 group-hover:scale-110 transition-transform select-none">
                  {cat.icon}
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
            );
          }

          return (
            <Card
              key={cat.slug}
              className="flex flex-col items-center justify-center p-5 text-center bg-app-elevated border border-dashed border-stroke-subtle opacity-60 cursor-not-allowed select-none"
            >
              <span className="text-4xl mb-3 grayscale opacity-70">
                {cat.icon}
              </span>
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
