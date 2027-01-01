'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import {
  APPLY_PATH,
  canOpenDashboard,
  canOpenWorkPage,
  ROLES_PATH,
  type DashboardKey,
  type DashboardRole,
} from '../../lib/dashboardRoles';
import { SignInNotice } from '../SignInNotice';

const linkClass =
  'inline-flex min-h-[48px] items-center justify-center rounded-full border border-stroke-medium px-5 text-base font-semibold text-content-primary hover:bg-app-elevated';

/**
 * Shows its children only to people who hold the role. Put it around DashboardShell, not inside:
 * its messages bring their own heading and main area.
 *
 * This only decides what is shown. The data itself is protected by the database rules.
 */
export function RoleGate({ role, children }: { role: DashboardRole; children: React.ReactNode }) {
  const { access } = useDashboardAccess();
  return (
    <Gate roles={[role]} canOpen={canOpenDashboard(access, role)}>
      {children}
    </Gate>
  );
}

/** The same for a work page that several dashboards share, also while a request is being checked. */
export function WorkPageGate({
  roles,
  children,
}: {
  roles: readonly DashboardKey[];
  children: React.ReactNode;
}) {
  const { access } = useDashboardAccess();
  return (
    <Gate roles={roles} canOpen={canOpenWorkPage(access, roles)}>
      {children}
    </Gate>
  );
}

/** For everyone who is signed in, whatever their role. */
export function SignedInGate({ children }: { children: React.ReactNode }) {
  return (
    <Gate roles={['consumer']} canOpen>
      {children}
    </Gate>
  );
}

function Gate({
  roles,
  canOpen,
  children,
}: {
  roles: readonly DashboardKey[];
  canOpen: boolean;
  children: React.ReactNode;
}) {
  const { t, locale } = useLocale();
  const { refreshSession } = useSession();
  const { status, access } = useDashboardAccess();
  const router = useRouter();

  const pending = roles.find((key) => access.pending.includes(key));
  const rejected = roles.find((key) => access.rejected.includes(key));
  const hasDashboard = access.allowed.length > 0;
  // Someone with a dashboard of their own goes there instead of reading that this one is closed
  const goesHome = status === 'ready' && !canOpen && !pending && !rejected && hasDashboard;
  useEffect(() => {
    if (goesHome) router.replace(`/${locale}/dashboard`);
  }, [goesHome, router, locale]);

  if (status === 'ready' && canOpen) return <>{children}</>;

  if (status === 'loading' || goesHome) return <DashboardLoading />;

  if (status === 'signedOut') {
    return (
      <Message title={t('dash-core:gate.signedOutTitle')}>
        <SignInNotice />
      </Message>
    );
  }
  if (status === 'error') {
    return (
      <Message title={t('dash-core:gate.errorTitle')} text={t('dash-core:gate.errorText')} alert>
        <Button variant="secondary" onClick={() => void refreshSession()}>
          {t('common:load.retry')}
        </Button>
      </Message>
    );
  }

  const state = pending ? 'pending' : rejected ? 'rejected' : 'noRole';
  const role = pending ?? rejected ?? roles[0]!;
  const roleName = t(`dash-core:roles.${role}`);
  const applyPath = state === 'noRole' ? APPLY_PATH[role] : hasDashboard ? undefined : ROLES_PATH;
  return (
    <Message
      title={t(`dash-core:gate.${state}Title`)}
      text={t(`dash-core:gate.${state}Text`, { role: roleName })}
    >
      <div className="flex flex-wrap justify-center gap-3">
        {hasDashboard && (
          <Link href={`/${locale}/dashboard`} className={linkClass}>
            {t('dash-core:gate.openConsumer')}
          </Link>
        )}
        {applyPath && (
          <Link href={`/${locale}${applyPath}`} className={linkClass}>
            {t(`dash-core:gate.${state === 'noRole' ? 'requestRole' : 'myRoles'}`)}
          </Link>
        )}
      </div>
    </Message>
  );
}

export function DashboardLoading() {
  const { t } = useLocale();
  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <h1 className="sr-only">{t('dash-core:title')}</h1>
      <p role="status" className="sr-only">
        {t('dash-core:gate.loading')}
      </p>
      {[0, 1, 2].map((n) => (
        <div
          key={n}
          aria-hidden="true"
          className="h-24 animate-pulse rounded-2xl bg-app-elevated motion-reduce:animate-none"
        />
      ))}
    </main>
  );
}

function Message({
  title,
  text,
  alert,
  children,
}: {
  title: string;
  text?: string;
  alert?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <div className="space-y-4 rounded-2xl border border-stroke-subtle bg-app-card p-6 text-center">
        <h1 className="text-2xl font-bold text-content-primary">{title}</h1>
        {text && (
          <p role={alert ? 'alert' : undefined} className="text-base text-content-secondary">
            {text}
          </p>
        )}
        {children}
      </div>
    </main>
  );
}
