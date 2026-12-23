'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { ChevronDown, Menu } from '@pranora/ui';
import { useSession } from '../../hooks/useSession';
import type { DashboardRole } from '../../lib/dashboardRoles';
import { DashboardSwitcher } from './DashboardSwitcher';

export interface DashboardNavItem {
  href: string;
  label: string;
  icon?: React.ReactNode;
  /** Highlight only on this exact address, not on the pages below it. */
  exact?: boolean;
}

export interface DashboardNavGroup {
  /** Leave out for the first links, which need no heading. */
  label?: string;
  items: DashboardNavItem[];
}

export interface DashboardShellProps {
  role: DashboardRole;
  /** The page's only h1. Start sections at h2. */
  title: string;
  /** Set when the pages inside bring their own h1; the title then only names the menu. */
  hideTitle?: boolean;
  /** A plain list of links, or links under headings. */
  navItems: DashboardNavItem[] | DashboardNavGroup[];
  children: React.ReactNode;
}

const isGroup = (entry: DashboardNavItem | DashboardNavGroup): entry is DashboardNavGroup =>
  'items' in entry;

/** Page frame for every dashboard: a sidebar on desktop, one menu button on smaller screens. */
export function DashboardShell({
  role,
  title,
  hideTitle = false,
  navItems,
  children,
}: DashboardShellProps) {
  const { t } = useLocale();
  const { isDemo } = useSession();
  const pathname = (usePathname() || '/').replace(/\/$/, '');
  const [open, setOpen] = useState(false);
  const menuId = useId();

  useEffect(() => setOpen(false), [pathname]);

  const links = navItems.filter((entry): entry is DashboardNavItem => !isGroup(entry));
  const groups = links.length ? [{ items: links }] : (navItems as DashboardNavGroup[]);
  const isActive = (item: DashboardNavItem) =>
    pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));
  const current = groups.flatMap((group) => group.items).find(isActive);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 lg:flex lg:gap-8">
      <div className="mb-6 space-y-4 lg:sticky lg:top-20 lg:mb-0 lg:max-h-[calc(100vh-6rem)] lg:w-60 lg:shrink-0 lg:self-start lg:overflow-y-auto">
        <DashboardSwitcher current={role} />
        <nav aria-label={hideTitle ? title : t('dash-core:navLabel')}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
            className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-2xl border border-stroke-medium bg-app-card px-4 text-base font-semibold text-content-primary lg:hidden"
          >
            <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="sr-only">{t('dash-core:navLabel')}: </span>
            <span className="min-w-0 flex-1 truncate text-left">{current?.label ?? title}</span>
            <ChevronDown
              className={`h-5 w-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          <div
            id={menuId}
            className={`mt-2 space-y-3 rounded-2xl border border-stroke-subtle bg-app-card p-2 lg:mt-0 lg:block ${open ? '' : 'hidden'}`}
          >
            {groups.map((group, index) => (
              <div key={group.label ?? index}>
                {group.label && (
                  <p
                    id={`${menuId}-${index}`}
                    className="px-3 pb-1 pt-2 text-sm font-semibold text-content-secondary"
                  >
                    {group.label}
                  </p>
                )}
                <ul
                  aria-labelledby={group.label ? `${menuId}-${index}` : undefined}
                  className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1"
                >
                  {group.items.map((item) => {
                    const active = item === current;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setOpen(false)}
                          className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 text-base transition-colors ${
                            active
                              ? 'bg-app-tinted font-semibold text-accent'
                              : 'text-content-primary hover:bg-app-elevated'
                          }`}
                        >
                          {item.icon}
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>
      </div>
      <main className="min-w-0 flex-1 space-y-6">
        {isDemo && (
          <p className="rounded-2xl border border-warning-line bg-warning-soft px-4 py-3 text-base text-warning">
            {t('dash-core:demoNote')}
          </p>
        )}
        {!hideTitle && (
          <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">{title}</h1>
        )}
        {children}
      </main>
    </div>
  );
}
