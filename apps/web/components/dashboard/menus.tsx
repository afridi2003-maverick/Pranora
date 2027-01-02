import { useLocale } from '@pranora/i18n';
import {
  CalendarCheck,
  ClipboardList,
  Clock,
  FileText,
  Heart,
  HeartHandshake,
  History,
  Hospital,
  HousePlus,
  LayoutDashboard,
  Megaphone,
  Mic,
  Package,
  PawPrint,
  Search,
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

/** Anyone may find an animal that needs help, so every menu has this. */
const REPORT_RESCUE: Item = ['rescue/report', 'dash-consumer:quick.rescue', Megaphone, true];

/** Anyone may have seen a lost pet, so every menu has the notices too. */
const LOST_FOUND: Item = ['rescue/lost-found', 'dash-work:rescuer.lostFoundPage.title', HeartHandshake];

/** Pages of the person, whatever their role. They end every menu. */
const EVERYONE: Group[] = [
  [
    'account',
    [
      ['account', 'dash-consumer:links.account', User],
      ['onboarding/roles', 'dash-core:requests.menuLabel', UserPlus],
    ],
  ],
];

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
  ...EVERYONE,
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
    LOST_FOUND,
    // Only owners report a lost pet: see useCanReportLost
    ['rescue/lost-found/report', 'dash-consumer:links.reportLost', Search],
    REPORT_RESCUE,
  ],
];

const [OVERVIEW, ...OWN_PAGES] = CONSUMER;
const CONSUMER_MENU: Group[] = [OVERVIEW!, FIND_SERVICES, ...OWN_PAGES];

/** The same for admins and super admins. An admin has no platform settings and cannot make admins. */
const DAILY_WORK: Group[] = [
  [
    'queues',
    [
      ['admin/rescue-queue', 'dash-admin:nav.rescue-queue', Siren],
      ['admin/verifications', 'dash-admin:nav.verifications', ShieldCheck],
    ],
  ],
  [
    'accounts',
    [
      ['admin/accounts', 'dash-admin:super.nav.accounts', TrendingUp],
      ['admin/payouts', 'dash-admin:nav.payouts', Wallet],
    ],
  ],
  [
    'manage',
    [
      ['admin/users', 'dash-admin:nav.users', Users],
      ['admin/articles', 'dash-admin:nav.articles', ClipboardList],
      ['admin/announcements', 'dash-admin:nav.announcements', Megaphone],
      ['admin/voice-trial', 'dash-admin:nav.voice-trial', Mic],
    ],
  ],
  ['rescueCommunity', [LOST_FOUND, REPORT_RESCUE]],
];

const ADMIN: Group[] = [
  [null, [['admin', 'dash-core:overview', LayoutDashboard, true]]],
  ...DAILY_WORK,
  [
    'platform',
    [
      ['admin/app-release', 'dash-admin:super.nav.app-release', Smartphone],
      ['admin/audit', 'dash-admin:super.nav.audit', History],
    ],
  ],
];

const SUPER_ADMIN: Group[] = [
  [null, [['superadmin', 'dash-core:overview', LayoutDashboard, true]]],
  ...DAILY_WORK,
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
        ['dashboard/doctor/online', 'dash-work:doctor.links.online', Video],
        ['dashboard/doctor/offline', 'dash-work:doctor.links.offline', Hospital],
        ['provider/schedule', 'dash-work:doctor.links.schedule', CalendarCheck],
      ],
    ],
    ['patients', [['dashboard/doctor/patients', 'dash-work:doctor.links.patients', History]]],
    [
      'practice',
      [
        ['dashboard/doctor/profile', 'dash-work:doctor.details.title', Stethoscope],
        ['provider/payouts', 'dash-work:doctor.links.payouts', Wallet],
      ],
    ],
    ['rescueCommunity', [LOST_FOUND, REPORT_RESCUE]],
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
    ['rescueCommunity', [LOST_FOUND, REPORT_RESCUE]],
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
        LOST_FOUND,
        REPORT_RESCUE,
      ],
    ],
  ],
};

/** Pages the doctor's menu leaves out but stays beside: what a booking opens, what other providers use too, and older addresses. */
const UNLISTED_DOCTOR_PAGES = [
  'provider/bookings',
  'provider/prescription',
  'provider/dashboard',
  'provider/clinic',
  'provider/doctors',
];

/** The work dashboards whose menu has this page. Empty when it belongs to none of them. */
export function workRolesForPage(path: string): WorkRole[] {
  const page = path.replace(/^\/|\/$/g, '');
  // A case opens from the rescuer's list, so it keeps that menu
  if (page.startsWith('rescue/cases/')) return ['rescuer'];
  if (UNLISTED_DOCTOR_PAGES.includes(page)) return ['doctor'];
  return (Object.keys(WORK) as WorkRole[]).filter((role) =>
    WORK[role].some(([, items]) => items.some(([itemPath]) => itemPath === page))
  );
}

/** Pages that open beside the consumer menu, without the language in front. */
const CONSUMER_PAGES = new Set(
  CONSUMER.flatMap(([, items]) => items.map(([path]) => `/${path}`)).concat(
    '/bookings/reminders',
    '/notifications',
    '/rescue/lost-found/report'
  )
);

// The bell in the header opens the notifications, so no menu lists them
const SHARED_PAGES = new Set(
  EVERYONE.flatMap(([, items]) => items.map(([path]) => `/${path}`)).concat('/notifications')
);

/** Pages that open beside the menu of whichever dashboard the person uses. */
export function isSharedPage(path: string): boolean {
  return SHARED_PAGES.has(path);
}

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
  // A doctor's own details have their page already
  const shared: Group[] =
    role === 'doctor'
      ? EVERYONE.map(([key, items]) => [key, items.filter(([path]) => path !== 'account')])
      : EVERYONE;
  return useMenu([...WORK[role], ...shared]);
}

/** The menu for the admin and super admin areas, and whose it is. */
export function useAdminMenu(): { role: 'admin' | 'superadmin'; menu: DashboardNavGroup[] } {
  const { access } = useDashboardAccess();
  const isSuper = access.allowed.includes('superadmin');
  return { role: isSuper ? 'superadmin' : 'admin', menu: useMenu([...(isSuper ? SUPER_ADMIN : ADMIN), ...EVERYONE]) };
}
