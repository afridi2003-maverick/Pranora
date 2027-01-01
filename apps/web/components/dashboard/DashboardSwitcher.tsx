'use client';

import React, { useId } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { ChevronDown } from '@pranora/ui';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import { dashboardHref, saveDashboardChoice, type DashboardKey } from '../../lib/dashboardRoles';
import { IconTile } from './IconTile';
import { ROLE_ICONS } from './roleIcons';

/** Names the open dashboard. Someone with several roles can change it here, except from the doctor's. */
export function DashboardSwitcher({
  current,
  showSingle = false,
}: {
  current: DashboardKey;
  /** Shows the name even when there is nothing to switch to. */
  showSingle?: boolean;
}) {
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
  const canSwitch =
    current !== 'doctor' && status === 'ready' && user !== null && options.length > 1;

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = options.find((key) => key === event.target.value);
    if (!next || !user) return;
    saveDashboardChoice(user.id, next);
    router.push(dashboardHref(locale, next));
  };

  const box =
    'items-center gap-3 rounded-2xl border border-stroke-subtle bg-app-card px-3 lg:min-h-[64px]';
  const name = (
    <span className="block truncate text-base font-semibold text-content-primary">
      {t(`dash-core:roles.${current}`)}
    </span>
  );

  // On a phone the menu button is enough when there is nothing to switch
  if (!canSwitch) {
    if (!showSingle) return null;
    return (
      <div className={`hidden lg:flex ${box}`}>
        <IconTile Icon={ROLE_ICONS[current]} />
        {name}
      </div>
    );
  }

  return (
    <div
      className={`relative flex min-h-[48px] min-w-0 flex-1 transition-colors focus-within:ring-2 focus-within:ring-stroke-focus hover:border-stroke-active ${box}`}
    >
      <IconTile Icon={ROLE_ICONS[current]} className="hidden lg:inline-flex" />
      <span className="min-w-0 flex-1">
        <label htmlFor={id} className="sr-only text-sm text-content-secondary lg:not-sr-only">
          {t('dash-core:switcher.label')}
        </label>
        <span aria-hidden="true">{name}</span>
      </span>
      <ChevronDown className="h-5 w-5 shrink-0 text-content-secondary" aria-hidden="true" />
      {/* The browser's own list, laid over the text above so it looks the same everywhere */}
      <select
        id={id}
        value={current}
        onChange={handleChange}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-app-card text-base text-content-primary opacity-0"
      >
        {options.map((key) => (
          <option key={key} value={key}>
            {t(`dash-core:roles.${key}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
