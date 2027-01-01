import type { DashboardKey } from '@pranora/api';
import type { AppIconName } from '../../components/ui';
import type { Tone } from '../../theme/tokens';

export interface MenuItem {
  route: string;
  icon: AppIconName;
  /** Text key. Without one the title of the screen is used. */
  label?: string;
}

export interface MenuGroup {
  /** Text key of the heading. */
  title: string;
  tone: Tone;
  items: MenuItem[];
}

const OWNER: MenuGroup[] = [
  {
    title: 'dash-core:groups.pets',
    tone: 'green',
    items: [
      { route: '/pets', icon: 'paw', label: 'dash-consumer:links.pets' },
      { route: '/medical', icon: 'file', label: 'dash-consumer:links.medical' },
      { route: '/vaccination', icon: 'vaccine', label: 'dash-consumer:links.vaccination' },
      { route: '/reminders', icon: 'clock', label: 'dash-consumer:links.reminders' },
    ],
  },
  {
    title: 'dash-core:groups.orders',
    tone: 'blue',
    items: [
      { route: '/bookings', icon: 'calendar', label: 'dash-consumer:links.bookings' },
      { route: '/online-consult', icon: 'video' },
      { route: '/calls/history', icon: 'phone' },
      { route: '/shop/orders', icon: 'package', label: 'dash-consumer:links.orders' },
    ],
  },
  {
    title: 'dash-core:groups.community',
    tone: 'rose',
    items: [
      { route: '/adoption/applications', icon: 'heart', label: 'dash-consumer:links.adoption' },
      { route: '/adoption/mine', icon: 'paw', label: 'dash-consumer:links.listings' },
      { route: '/adoption/saved', icon: 'bookmark' },
      { route: '/rescue/status', icon: 'rescue', label: 'dash-consumer:links.reports' },
      { route: '/rescue/lost-found', icon: 'search' },
    ],
  },
];

const doctorLink = (name: string) => `dash-work:doctor.links.${name}`;

export const CLINIC: MenuItem[] = [
  { route: '/provider/dashboard', icon: 'clinic', label: doctorLink('clinic') },
  { route: '/provider/bookings', icon: 'clipboard', label: doctorLink('bookings') },
  { route: '/provider/online', icon: 'video', label: doctorLink('online') },
  { route: '/provider/schedule', icon: 'calendar', label: doctorLink('schedule') },
  { route: '/provider/prescription', icon: 'file', label: doctorLink('prescription') },
  { route: '/provider/clinic', icon: 'pencil', label: doctorLink('clinicSetup') },
  { route: '/provider/doctors', icon: 'users', label: doctorLink('doctors') },
];
export const PROFILE: MenuItem = {
  route: '/provider/profile',
  icon: 'user',
  label: doctorLink('profile'),
};
export const PAYOUTS: MenuItem = {
  route: '/provider/payouts',
  icon: 'wallet',
  label: doctorLink('payouts'),
};

const adminPage = (id: string, icon: AppIconName): MenuItem => ({
  route: `/admin/${id}`,
  icon,
  label: `dash-admin:nav.${id}`,
});

export const ADMIN: MenuItem[] = [
  adminPage('verifications', 'shield'),
  adminPage('rescue-queue', 'emergency'),
  adminPage('moderation', 'flag'),
  adminPage('refunds', 'undo'),
  adminPage('payouts', 'wallet'),
  adminPage('orders', 'package'),
  adminPage('users', 'users'),
  adminPage('content', 'file'),
  adminPage('articles', 'book'),
  adminPage('announcements', 'megaphone'),
  adminPage('audit', 'history'),
];

const superPage = (id: string, icon: AppIconName): MenuItem => ({
  route: `/superadmin/${id}`,
  icon,
  label: `dash-admin:super.nav.${id}`,
});

/** Pages only a super admin can use. */
export const SUPER_ADMIN: MenuItem[] = [
  superPage('admins', 'user-plus'),
  superPage('settings', 'settings'),
  superPage('app-release', 'download'),
  superPage('audit', 'history'),
];

/**
 * Every page of a person, grouped. This only decides what is shown; the database decides who may see the data.
 */
export function accountMenu({
  allowed,
  isVet,
  isWorker,
}: {
  allowed: DashboardKey[];
  /** Approved vets have a profile of their own, also without a clinic. */
  isVet: boolean;
  /** Takes sitting, walking or training bookings. */
  isWorker: boolean;
}): MenuGroup[] {
  const has = (...keys: DashboardKey[]) => keys.some((key) => allowed.includes(key));
  const work: MenuGroup[] = [];
  const add = (key: string, items: MenuItem[]) =>
    work.push({ title: `dash-core:roles.${key}`, tone: 'violet', items });

  if (has('superadmin')) add('superadmin', SUPER_ADMIN);
  if (has('admin', 'superadmin')) {
    // A super admin has a fuller audit log of their own
    add('admin', has('superadmin') ? ADMIN.filter((page) => page.route !== '/admin/audit') : ADMIN);
  }
  if (has('doctor', 'provider')) {
    add(has('doctor') ? 'doctor' : 'provider', [...CLINIC, ...(isVet ? [PROFILE] : []), PAYOUTS]);
  }
  if (has('vendor')) {
    add('vendor', [
      {
        route: '/dashboard/vendor/orders',
        icon: 'clipboard',
        label: 'dash-work:vendor.links.orders',
      },
      {
        route: '/dashboard/vendor/products',
        icon: 'package',
        label: 'dash-work:vendor.links.products',
      },
      { ...PAYOUTS, route: '/provider/payouts?kind=shop' },
      { route: '/shop', icon: 'shop', label: 'dash-work:vendor.links.shop' },
    ]);
  }
  if (has('shelter')) {
    add('shelter', [
      { route: '/shelter/dashboard', icon: 'home' },
      { route: '/shelter/rescue-queue', icon: 'emergency' },
      { route: '/adoption/review', icon: 'clipboard' },
    ]);
  }
  if (has('rescuer')) {
    add('rescuer', [
      { route: '/rescue/assignments', icon: 'rescue', label: 'dash-work:rescuer.links.cases' },
      {
        route: '/rescue/availability',
        icon: 'clock',
        label: 'dash-work:rescuer.links.availability',
      },
      { route: '/rescue/report', icon: 'plus', label: 'dash-work:rescuer.links.report' },
    ]);
  }

  return [
    ...work,
    ...(has('consumer') ? OWNER : []),
    {
      title: 'dash-core:groups.work',
      tone: 'amber',
      items: [
        ...(isWorker
          ? [{ route: '/sitting/jobs', icon: 'briefcase', label: 'sitting:jobs.link' } as const]
          : []),
        { route: '/onboarding/roles', icon: 'user-plus', label: 'dash-core:requests.menuLabel' },
      ],
    },
  ];
}
