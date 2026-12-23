'use client';

import React, { useId } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import { dashboardHref, saveDashboardChoice, type DashboardKey } from '../../lib/dashboardRoles';

/** Lets someone with several roles move between dashboards. Hidden when there is only one. */
export function DashboardSwitcher({ current }: { current: DashboardKey }) {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  const router = useRouter();
  const id = useId();

  // The super admin menu already contains the admin pages
  const allowed = access.allowed.filter(
    (key) => key !== 'admin' || !access.allowed.includes('superadmin')
  );
  const options = allowed.includes(current) ? allowed : [current, ...allowed];
  if (status !== 'ready' || !user || options.length < 2) return null;

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = options.find((key) => key === event.target.value);
    if (!next) return;
    saveDashboardChoice(user.id, next);
    router.push(dashboardHref(locale, next));
  };

  return (
    <nav aria-label={t('dash-core:switcher.label')} className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-content-secondary">
        {t('dash-core:switcher.label')}
      </label>
      <select
        id={id}
        value={current}
        onChange={handleChange}
        className="min-h-[48px] w-full rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
      >
        {options.map((key) => (
          <option key={key} value={key}>
            {t(`dash-core:roles.${key}`)}
          </option>
        ))}
      </select>
    </nav>
  );
}
