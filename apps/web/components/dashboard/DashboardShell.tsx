'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { AlertCircle, Menu, type LucideIcon } from '@pranora/ui';
import { AddPhoneCard } from '../../features/auth/AddPhoneCard';
import { useSession } from '../../hooks/useSession';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import {
  dashboardHref,
  saveDashboardChoice,
  switchableDashboards,
  type DashboardKey,
  type DashboardRole,
} from '../../lib/dashboardRoles';
import { DashboardSwitcher } from './DashboardSwitcher';
import { PageIconContext } from './PageHeading';
import { ROLE_ICONS } from './roleIcons';
import { UnreadNotice } from './UnreadNotice';

export interface DashboardNavItem {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Highlight only on this exact address, not on the pages below it. */
  exact?: boolean;
  /** Set on a link to another dashboard, which is then remembered as the last one used. */
  dashboard?: DashboardKey;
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
  /** Set when the page inside brings its own main element and margins. */
  pageHasMain?: boolean;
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
  pageHasMain = false,
  children,
}: DashboardShellProps) {
  const { t, locale } = useLocale();
  const { isDemo, user } = useSession();
  const { access } = useDashboardAccess();
  const pathname = (usePathname() || '/').replace(/\/$/, '');
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const menuId = useId();

  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  // On phones the open menu lies over the page, so a tap outside or Escape puts it away
  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const links = navItems.filter((entry): entry is DashboardNavItem => !isGroup(entry));
  const others = switchableDashboards(access).filter((key) => key !== role);
  const groups: DashboardNavGroup[] = [
    ...(links.length ? [{ items: links }] : (navItems as DashboardNavGroup[])),
    ...(others.length
      ? [
          {
            label: t('dash-core:groups.switch'),
            items: others.map((key) => ({
              href: dashboardHref(locale, key),
              label: t(`dash-core:roles.${key}`),
              icon: ROLE_ICONS[key],
              exact: true,
              dashboard: key,
            })),
          },
        ]
      : []),
  ];
  const isActive = (item: DashboardNavItem) => {
    const [address = '', query] = item.href.split('?');
    if (pathname !== address && (item.exact || !pathname.startsWith(`${address}/`))) return false;
    return [...new URLSearchParams(query)].every(([key, value]) => searchParams?.get(key) === value);
  };
  const items = groups.flatMap((group) => group.items);
  // The closest one: "My orders" rather than the shop above it
  const current = items
    .filter(isActive)
    .reduce<DashboardNavItem | undefined>(
      (best, item) => (best && best.href.length >= item.href.length ? best : item),
      undefined
    );
  // The overview stands for the whole dashboard; the pages below it have their own icon
  const pageIcon = (current === items[0] ? undefined : current?.icon) ?? ROLE_ICONS[role];

  const Content = pageHasMain ? 'div' : 'main';

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 lg:flex lg:gap-8">
      <div
        ref={menuRef}
        className="relative z-20 mb-5 flex gap-3 lg:sticky lg:top-20 lg:mb-0 lg:block lg:max-h-[calc(100vh-6rem)] lg:w-64 lg:shrink-0 lg:space-y-3 lg:self-start lg:overflow-y-auto"
      >
        <DashboardSwitcher current={role} showSingle />
        <nav
          aria-label={hideTitle ? title : t('dash-core:navLabel')}
          className="min-w-0 flex-1 lg:flex-none"
        >
          <button
            ref={buttonRef}
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
            className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-2xl border border-stroke-subtle bg-app-card px-3 text-base font-semibold text-content-primary lg:hidden"
          >
            <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="sr-only">{t('dash-core:navLabel')}: </span>
            <span className="min-w-0 flex-1 truncate text-left">{current?.label ?? title}</span>
          </button>
          <div
            id={menuId}
            className={`absolute inset-x-0 top-full mt-2 max-h-[min(65vh,calc(100dvh-15rem))] space-y-2 overflow-y-auto rounded-2xl border border-stroke-medium bg-app-card p-2 shadow-3 lg:static lg:mt-0 lg:block lg:max-h-none lg:overflow-visible lg:border-stroke-subtle lg:shadow-none ${open ? '' : 'hidden'}`}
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
                  className="grid gap-0.5 sm:grid-cols-2 lg:grid-cols-1"
                >
                  {group.items.map((item) => {
                    const active = item === current;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => {
                            setOpen(false);
                            if (item.dashboard && user) saveDashboardChoice(user.id, item.dashboard);
                          }}
                          className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 text-base transition-colors lg:min-h-[44px] ${
                            active
                              ? 'bg-app-tinted font-semibold text-accent'
                              : 'text-content-primary hover:bg-app-elevated'
                          }`}
                        >
                          {item.icon && (
                            <item.icon
                              className={`h-5 w-5 shrink-0 ${active ? '' : 'text-content-secondary'}`}
                              aria-hidden="true"
                            />
                          )}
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
      <Content className="dash-rise min-w-0 flex-1 space-y-6">
        {isDemo && (
          <p className="flex items-start gap-2 rounded-xl border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {t('dash-core:demoNote')}
          </p>
        )}
        {!hideTitle && (
          <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">{title}</h1>
        )}
        {role !== 'admin' && role !== 'superadmin' && <AddPhoneCard />}
        {current !== undefined && current === items[0] && <UnreadNotice />}
        <PageIconContext.Provider value={pageIcon}>
          {pageHasMain ? (
            // Takes back the margins of this frame, because the page has its own. A page as tall as
            // the screen, such as the map, leaves out the height this frame takes.
            <div>
              <div className="-mx-4 -mt-5 [--frame-height:6rem] lg:-mt-6 lg:[--frame-height:1.5rem]">
                {children}
              </div>
            </div>
          ) : (
            children
          )}
        </PageIconContext.Provider>
      </Content>
    </div>
  );
}
