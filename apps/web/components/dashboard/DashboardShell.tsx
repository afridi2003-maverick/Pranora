'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import type { DashboardRole } from '../../lib/dashboardRoles';
import { DashboardSwitcher } from './DashboardSwitcher';

export interface DashboardNavItem {
  href: string;
  label: string;
  icon?: React.ReactNode;
  /** Highlight only on this exact address, not on the pages below it. */
  exact?: boolean;
}

export interface DashboardShellProps {
  role: DashboardRole;
  /** The page's only h1. Start sections at h2. */
  title: string;
  /** Set when the pages inside bring their own h1; the title then only names the menu. */
  hideTitle?: boolean;
  /** More room for pages with wide tables. */
  wide?: boolean;
  navItems: DashboardNavItem[];
  children: React.ReactNode;
}

/** Page frame for every dashboard: a sidebar on desktop, a row of tabs on phones. */
export function DashboardShell({
  role,
  title,
  hideTitle = false,
  wide = false,
  navItems,
  children,
}: DashboardShellProps) {
  const { t } = useLocale();
  const pathname = (usePathname() || '/').replace(/\/$/, '');
  const activeLink = useRef<HTMLAnchorElement>(null);

  // On phones the current tab can be outside the visible part of the row
  useEffect(() => {
    const row = activeLink.current?.closest('ul');
    if (row && activeLink.current) row.scrollLeft = activeLink.current.offsetLeft - 16;
  }, [pathname]);

  return (
    <div className={`mx-auto px-4 py-6 lg:flex lg:gap-8 ${wide ? 'max-w-[1380px]' : 'max-w-6xl'}`}>
      <div className="mb-6 space-y-4 lg:mb-0 lg:w-60 lg:shrink-0">
        <DashboardSwitcher current={role} />
        <nav aria-label={hideTitle ? title : t('dash-core:navLabel')}>
          <ul className="relative flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-2xl lg:border lg:border-stroke-subtle lg:bg-app-card lg:p-2">
            {navItems.map((item) => {
              const active =
                pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));
              return (
                <li key={item.href} className="shrink-0">
                  <Link
                    ref={active ? activeLink : undefined}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border px-4 text-sm font-medium transition-colors lg:whitespace-normal lg:border-transparent ${
                      active
                        ? 'border-transparent bg-btn-primary font-semibold text-btn-primary-text'
                        : 'border-stroke-subtle bg-app-card text-content-secondary hover:bg-app-elevated hover:text-content-primary lg:bg-transparent'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      <main className="min-w-0 flex-1 space-y-8">
        {!hideTitle && (
          <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">{title}</h1>
        )}
        {children}
      </main>
    </div>
  );
}
