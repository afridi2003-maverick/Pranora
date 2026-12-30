import { useLocale } from '@pranora/i18n';
import {
  Bell,
  CalendarCheck,
  ClipboardList,
  Clock,
  FileText,
  Flag,
  Heart,
  HeartHandshake,
  History,
  HousePlus,
  LayoutDashboard,
  Megaphone,
  Mic,
  Package,
  Pencil,
  PawPrint,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Siren,
  Smartphone,
  Stethoscope,
  Syringe,
  TrendingUp,
  User,
  UserPlus,
  Users,
  Video,
  Wallet,
  type LucideIcon,
} from '@pranora/ui';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import type { WorkRole } from '../../lib/dashboardRoles';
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
      ['online-consult', 'dash-consumer:links.onlineConsult', Video],
      ['shop/orders', 'dash-consumer:links.orders', Package],
    ],
  ],
  [
    'community',
    [
      ['adoption/applications', 'dash-consumer:links.adoption', Heart],
      ['adoption/mine', 'dash-consumer:links.listings', PawPrint],
      ['rescue/status', 'dash-consumer:links.reports', HeartHandshake],
    ],
  ],
  [
    'messages',
    [
      ['notifications', 'dash-consumer:links.notifications', Bell],
      ['account', 'dash-consumer:links.account', User],
    ],
  ],
  ['work', [['onboarding/roles', 'dash-core:requests.title', UserPlus]]],
];

/**
 * Services the owner's menu also links to. They are not in CONSUMER, because visitors and people
 * working from another dashboard open them too: see isOwnerServicePage.
 */
const FIND_SERVICES: Group = [
  'find',
  [
    ['clinics', 'dash-consumer:links.clinics', Stethoscope],
    ['shop', 'dash-consumer:links.shop', ShoppingBag],
    ['adoption', 'dash-consumer:links.adopt', PawPrint],
    ['map?service=shelter', 'dash-consumer:links.shelters', HousePlus, true],
    ['rescue/report', 'dash-consumer:links.rescue', Megaphone, true],
  ],
];

const [OVERVIEW, ...OWN_PAGES] = CONSUMER;
const CONSUMER_MENU: Group[] = [OVERVIEW!, FIND_SERVICES, ...OWN_PAGES];

const REVIEW_QUEUES: Item[] = [
  ['admin/rescue-queue', 'dash-admin:nav.rescue-queue', Siren],
  ['admin/verifications', 'dash-admin:nav.verifications', ShieldCheck],
];
const PAYOUTS: Item = ['admin/payouts', 'dash-admin:nav.payouts', Wallet];
const USERS: Item = ['admin/users', 'dash-admin:nav.users', Users];
const PUBLISHING: Item[] = [
  ['admin/articles', 'dash-admin:nav.articles', ClipboardList],
  ['admin/announcements', 'dash-admin:nav.announcements', Megaphone],
];

const ADMIN: Group[] = [
  [null, [['admin', 'dash-core:overview', LayoutDashboard, true]]],
  [
    'queues',
    [
      ...REVIEW_QUEUES,
      ['admin/moderation', 'dash-admin:nav.moderation', Flag],
      ['admin/orders', 'dash-admin:nav.orders', Package],
      ['admin/refunds', 'dash-admin:nav.refunds', RotateCcw],
      PAYOUTS,
    ],
  ],
  [
    'manage',
    [
      USERS,
      ['admin/content', 'dash-admin:nav.content', FileText],
      ...PUBLISHING,
      ['admin/voice-trial', 'dash-admin:nav.voice-trial', Mic],
    ],
  ],
  ['history', [['admin/audit', 'dash-admin:nav.audit', History]]],
];

/** Part of an admin's work as well. Orders, refunds, moderation, content and the voice trial are left to the admins. */
const SUPER_ADMIN: Group[] = [
  [null, [['superadmin', 'dash-core:overview', LayoutDashboard, true]]],
  ['queues', REVIEW_QUEUES],
  ['accounts', [['superadmin/accounts', 'dash-admin:super.nav.accounts', TrendingUp], PAYOUTS]],
  ['manage', [USERS, ...PUBLISHING]],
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

const WORK: Record<WorkRole, Group[]> = {
  doctor: [
    [null, [['dashboard/doctor', 'dash-core:overview', LayoutDashboard, true]]],
    [
      'appointments',
      [
        ['provider/bookings', 'dash-work:doctor.links.bookings', ClipboardList],
        ['dashboard/doctor/online', 'dash-work:doctor.links.online', Video],
        ['provider/schedule', 'dash-work:doctor.links.schedule', CalendarCheck],
      ],
    ],
    ['patients', [['provider/prescription', 'dash-work:doctor.links.prescription', FileText]]],
    [
      'clinic',
      [
        ['provider/dashboard', 'dash-work:doctor.links.clinic', Stethoscope],
        ['provider/clinic', 'dash-work:doctor.links.clinicSetup', Pencil],
        ['provider/doctors', 'dash-work:doctor.links.doctors', Users],
        ['dashboard/doctor/profile', 'dash-work:doctor.links.profile', User],
        ['provider/payouts', 'dash-work:doctor.links.payouts', Wallet],
      ],
    ],
  ],
  vendor: [
    [null, [['dashboard/vendor', 'dash-core:overview', LayoutDashboard, true]]],
    [
      'shop',
      [
        ['dashboard/vendor/orders', 'dash-work:vendor.links.orders', ClipboardList],
        ['dashboard/vendor/products', 'dash-work:vendor.links.products', Package],
        ['shop', 'dash-work:vendor.links.shop', ShoppingBag],
      ],
    ],
    ['money', [['provider/payouts', 'dash-work:vendor.links.payouts', Wallet]]],
  ],
  rescuer: [
    [null, [['dashboard/rescuer', 'dash-core:overview', LayoutDashboard, true]]],
    [
      'work',
      [
        ['rescue/assignments', 'dash-work:rescuer.links.cases', Siren],
        ['dashboard/rescuer/availability', 'dash-work:rescuer.links.availability', Clock],
      ],
    ],
    [
      'rescueCommunity',
      [
        ['rescue/lost-found', 'dash-work:rescuer.links.lostFound', HeartHandshake],
        ['rescue/report', 'dash-work:rescuer.links.report', Megaphone],
      ],
    ],
  ],
};

/** The work dashboards whose menu has this page. Empty when it belongs to none of them. */
export function workRolesForPage(path: string): WorkRole[] {
  const page = path.replace(/^\/|\/$/g, '');
  // A case opens from the rescuer's list, so it keeps that menu
  if (page.startsWith('rescue/cases/')) return ['rescuer'];
  return (Object.keys(WORK) as WorkRole[]).filter((role) =>
    WORK[role].some(([, items]) => items.some(([itemPath]) => itemPath === page))
  );
}

/** Pages that open beside the consumer menu, without the language in front. */
const CONSUMER_PAGES = new Set(
  CONSUMER.flatMap(([, items]) => items.map(([path]) => `/${path}`)).concat('/bookings/reminders')
);

export function isConsumerPage(path: string): boolean {
  return CONSUMER_PAGES.has(path.replace(/\/$/, ''));
}

/** The services and the pages below them, which keep the menu of a pet owner. */
const OWNER_SERVICES =
  /^\/(clinics|services|shop|adoption|map|book|pet-taxi|sitting|training|rescue\/(report|lost-found))(\/|$)/;

export function isOwnerServicePage(path: string): boolean {
  return OWNER_SERVICES.test(path);
}

/** Pages that belong to a dashboard for everyone, even while the roles are still loading. */
const DASHBOARD_AREA =
  /^\/(dashboard|admin|superadmin|provider\/(?!onboarding)|shelter\/(?!onboarding))/;

/** Whether this page is part of a dashboard, so the header leaves the site links out. */
export function isDashboardPage(path: string, workRole: WorkRole | null): boolean {
  return workRole !== null || isConsumerPage(path) || DASHBOARD_AREA.test(path);
}

function useMenu(groups: Group[]): DashboardNavGroup[] {
  const { t, locale } = useLocale();
  return groups.map(([key, items]) => ({
    label: key ? t(`dash-core:groups.${key}`) : undefined,
    items: items.map(([path, labelKey, Icon, exact]) => ({
      href: `/${locale}/${path}`,
      label: t(labelKey),
      icon: Icon,
      exact,
    })),
  }));
}

export function useConsumerMenu(): DashboardNavGroup[] {
  return useMenu(CONSUMER_MENU);
}

export function useWorkMenu(role: WorkRole): DashboardNavGroup[] {
  return useMenu(WORK[role]);
}

/** The menu for the admin and super admin areas, and whose it is. */
export function useAdminMenu(): { role: 'admin' | 'superadmin'; menu: DashboardNavGroup[] } {
  const { access } = useDashboardAccess();
  const isSuper = access.allowed.includes('superadmin');
  return { role: isSuper ? 'superadmin' : 'admin', menu: useMenu(isSuper ? SUPER_ADMIN : ADMIN) };
}
