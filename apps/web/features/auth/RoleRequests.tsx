'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { requestRole } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Button, Chip, Modal } from '@pranora/ui';
import { IconTile, PageHeading } from '../../components/dashboard';
import { ROLE_ICONS } from '../../components/dashboard/roleIcons';
import { useToast } from '../../components/ToastProvider';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import { APPLY_PATH, dashboardHref, type DashboardKey } from '../../lib/dashboardRoles';

const CHIP = { verified: 'completed', pending: 'pending', rejected: 'neutral' } as const;

const ROLES = ['rescuer', 'doctor', 'vendor', 'provider', 'shelter'] as const;

const linkClass =
  'inline-flex min-h-[48px] items-center justify-center rounded-full border border-stroke-medium px-5 text-base font-semibold text-content-primary hover:bg-app-elevated';

/** The roles a person holds or waits for. Rescuers apply here; businesses have their own form. */
export function RoleRequests() {
  const { t, locale } = useLocale();
  const { supabase, user, isLive, refreshSession } = useSession();
  const { status, access } = useDashboardAccess();
  const { showToast } = useToast();
  const [isAsking, setIsAsking] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Demo only: the request stays on this screen. */
  const [demoSent, setDemoSent] = useState(false);

  if (status === 'loading') {
    return (
      <>
        <PageHeading title={t('dash-core:requests.title')} />
        <p role="status" className="text-base text-content-secondary">
          {t('dash-core:requests.loading')}
        </p>
      </>
    );
  }
  if (status === 'error') {
    return (
      <>
        <PageHeading title={t('dash-core:requests.title')} />
        <p role="alert" className="text-base text-danger">
          {t('dash-core:gate.errorText')}
        </p>
        <Button variant="secondary" onClick={() => void refreshSession()}>
          {t('common:load.retry')}
        </Button>
      </>
    );
  }

  const stateOf = (role: DashboardKey) => {
    if (access.allowed.includes(role)) return 'verified';
    if (access.pending.includes(role) || (demoSent && role === 'rescuer')) return 'pending';
    return access.rejected.includes(role) ? 'rejected' : 'none';
  };

  const openRequest = () => {
    setFailed(false);
    setIsAsking(true);
  };

  const send = async () => {
    if (!user) return;
    setIsSending(true);
    setFailed(false);
    try {
      if (isLive) {
        const result = await requestRole(supabase, user.id, 'rescuer');
        // Already asked, for example in another tab: reloading shows where that request stands
        if (!result.success && result.code !== '23505') {
          setFailed(true);
          return;
        }
        if (result.success) {
          showToast({ type: 'success', message: t('dash-core:requests.sent') });
        }
        setIsAsking(false);
        await refreshSession();
      } else {
        setDemoSent(true);
        setIsAsking(false);
      }
    } catch {
      setFailed(true);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <PageHeading title={t('dash-core:requests.title')} text={t('dash-core:requests.text')} />

      <ul className="space-y-3">
        {ROLES.map((role) => {
          const state = stateOf(role);
          const roleName = t(`dash-core:roles.${role}`);
          return (
            <li
              key={role}
              className="flex flex-col gap-4 rounded-2xl border border-stroke-subtle bg-app-card p-4 sm:flex-row sm:items-center"
            >
              <IconTile Icon={ROLE_ICONS[role]} />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-content-primary">{roleName}</h2>
                  {state !== 'none' && (
                    <Chip
                      label={t(`dash-core:requests.state.${state}`)}
                      variant="status"
                      statusType={CHIP[state]}
                    />
                  )}
                </div>
                <p className="text-base text-content-secondary">
                  {t(
                    state === 'pending' || state === 'rejected'
                      ? `dash-core:requests.${state}Text`
                      : `dash-core:requests.about.${role}`
                  )}
                </p>
              </div>
              {state === 'verified' && (
                <Link href={dashboardHref(locale, role)} className={linkClass}>
                  {t('dash-core:requests.open')}
                </Link>
              )}
              {state === 'none' &&
                (role === 'rescuer' ? (
                  <Button variant="primary" onClick={openRequest}>
                    {t('dash-core:requests.apply')}
                  </Button>
                ) : (
                  <Link href={`/${locale}${APPLY_PATH[role]}`} className={linkClass}>
                    {t('dash-core:requests.register')}
                  </Link>
                ))}
            </li>
          );
        })}
      </ul>

      <Modal
        isOpen={isAsking}
        onClose={() => !isSending && setIsAsking(false)}
        title={t('dash-core:requests.confirmTitle')}
      >
        <div className="space-y-4">
          <p className="text-base text-content-secondary">{t('dash-core:requests.confirmText')}</p>
          {failed && (
            <p role="alert" className="text-base text-danger">
              {t('dash-core:requests.failed')}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={() => setIsAsking(false)} disabled={isSending}>
              {t('dash-core:requests.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void send()} isLoading={isSending}>
              {t('dash-core:requests.send')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
