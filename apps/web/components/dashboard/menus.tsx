import React from 'react';
import { useLocale } from '@pranora/i18n';
import {
  AlertCircle,
  Bell,
  CalendarCheck,
  ClipboardList,
  FileText,
  Flag,
  Heart,
  HeartHandshake,
  History,
  LayoutDashboard,
  Megaphone,
  Package,
  PawPrint,
  RotateCcw,
  Settings,
  ShieldCheck,
  Siren,
  Smartphone,
  Syringe,
  User,
  Users,
  Wallet,
  type LucideIcon,
} from '@pranora/ui';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import type { DashboardNavGroup } from './DashboardShell';

type Item = [path: string, labelKey: string, Icon: LucideIcon, exact?: boolean];
type Group = [groupKey: string | null, items: Item[]];

const CONSUMER: Group[] = [
  [null, [['dashboard/consumer', 'dash-core:overview', LayoutDashboard, true]]],
  [
    'pets',
    [
      ['pets', 'dash-consumer:links.pets', PawPrint],
      ['medical', 'dash-consumer:links.medical', FileText],
      ['vaccination', 'dash-consumer:links.vaccination', Syringe],
      ['reminders', 'dash-consumer:links.reminders', CalendarCheck],
    ],
  ],
  [
    'orders',
    [
      ['bookings', 'dash-consumer:links.bookings', ClipboardList],
      ['shop/orders', 'dash-consumer:links.orders', Package],
    ],
  ],
  [
    'community',
    [
      ['adoption/applications', 'dash-consumer:links.adoption', Heart],
      ['rescue/status', 'dash-consumer:links.reports', HeartHandshake],
    ],
  ],
  ['messages', [['notifications', 'dash-consumer:links.notifications', Bell]]],
];

const ADMIN_WORK: Group[] = [
  [
    'queues',
    [
      ['admin/rescue-queue', 'dash-admin:nav.rescue-queue', Siren],
      ['admin/verifications', 'dash-admin:nav.verifications', ShieldCheck],
      ['admin/moderation', 'dash-admin:nav.moderation', Flag],
      ['admin/refunds', 'dash-admin:nav.refunds', RotateCcw],
      ['admin/payouts', 'dash-admin:nav.payouts', Wallet],
    ],
  ],
  [
    'manage',
    [
      ['admin/users', 'dash-admin:nav.users', Users],
      ['admin/content', 'dash-admin:nav.content', FileText],
      ['admin/announcements', 'dash-admin:nav.announcements', Megaphone],
    ],
  ],
];

const ADMIN: Group[] = [
  [null, [['admin', 'dash-core:overview', LayoutDashboard, true]]],
  ...ADMIN_WORK,
  ['history', [['admin/audit', 'dash-admin:nav.audit', History]]],
];

/** Everything an admin has as well, so a super admin works from one menu. */
const SUPER_ADMIN: Group[] = [
  [
    null,
    [
      ['superadmin', 'dash-core:overview', LayoutDashboard, true],
      ['admin', 'dash-admin:super.nav.work', AlertCircle, true],
    ],
  ],
  ...ADMIN_WORK,
  [
    'platform',
    [
      ['superadmin/admins', 'dash-admin:super.nav.admins', User],
      ['superadmin/settings', 'dash-admin:super.nav.settings', Settings],
      ['superadmin/app-release', 'dash-admin:super.nav.app-release', Smartphone],
      ['superadmin/audit', 'dash-admin:super.nav.audit', History],
    ],
  ],
];

/** Pages that open beside the consumer menu, without the language in front. */
const CONSUMER_PAGES = new Set(
  CONSUMER.flatMap(([, items]) => items.map(([path]) => `/${path}`)).concat('/bookings/reminders')
);

export function isConsumerPage(path: string): boolean {
  return CONSUMER_PAGES.has(path.replace(/\/$/, ''));
}

function useMenu(groups: Group[]): DashboardNavGroup[] {
  const { t, locale } = useLocale();
  return groups.map(([key, items]) => ({
    label: key ? t(`dash-core:groups.${key}`) : undefined,
    items: items.map(([path, labelKey, Icon, exact]) => ({
      href: `/${locale}/${path}`,
      label: t(labelKey),
      icon: <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />,
      exact,
    })),
  }));
}

export function useConsumerMenu(): DashboardNavGroup[] {
  return useMenu(CONSUMER);
}

/** The menu for the admin and super admin areas, and whose it is. */
export function useAdminMenu(): { role: 'admin' | 'superadmin'; menu: DashboardNavGroup[] } {
  const { access } = useDashboardAccess();
  const isSuper = access.allowed.includes('superadmin');
  return { role: isSuper ? 'superadmin' : 'admin', menu: useMenu(isSuper ? SUPER_ADMIN : ADMIN) };
}
