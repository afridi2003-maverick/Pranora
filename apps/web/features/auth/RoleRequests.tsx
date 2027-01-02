'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { readSignupRoles, reapplyForRole, requestRole, type SignupRole } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import type { UserRole } from '@pranora/types';
import { Button, Chip, Input, Modal } from '@pranora/ui';
import { licenceNumberSchema } from '@pranora/validation';
import { IconTile, PageHeading } from '../../components/dashboard';
import { ROLE_ICONS } from '../../components/dashboard/roleIcons';
import { useToast } from '../../components/ToastProvider';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import { APPLY_PATH, dashboardHref, type DashboardKey } from '../../lib/dashboardRoles';

const CHIP = { verified: 'completed', pending: 'pending', rejected: 'neutral' } as const;

const ROLES = ['rescuer', 'doctor', 'vendor', 'provider', 'shelter'] as const;

/** Shown only to people who hold or asked for one of these; nobody is invited to them here. */
const NOT_OFFERED: readonly DashboardKey[] = ['provider', 'shelter'];

type AskedRole = Extract<UserRole, 'rescuer' | 'vet' | 'shelter' | 'provider'>;

const linkClass =
  'inline-flex min-h-[48px] items-center justify-center rounded-full border border-stroke-medium px-5 text-base font-semibold text-content-primary hover:bg-app-elevated';

/**
 * The roles a person holds or waits for. Rescuers and vets apply here; businesses have their own
 * form. A rejected request can be sent again.
 */
export function RoleRequests() {
  const { t, locale } = useLocale();
  const { supabase, user, roles, isLive, refreshSession } = useSession();
  const { status, access } = useDashboardAccess();
  const { showToast } = useToast();
  const [asking, setAsking] = useState<{ role: AskedRole; title: string; again: boolean } | null>(
    null
  );
  const [number, setNumber] = useState('');
  const [numberError, setNumberError] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Demo only: the request stays on this screen. */
  const [demoSent, setDemoSent] = useState<DashboardKey[]>([]);
  /** Roles chosen at sign up. They come first, and their requests open one after the other. */
  const [chosen, setChosen] = useState<SignupRole[]>([]);
  const opened = useRef(new Set<SignupRole>());

  useEffect(() => {
    setChosen(readSignupRoles(new URLSearchParams(window.location.search).get('apply')));
  }, []);

  const stateOf = (role: DashboardKey) => {
    if (access.allowed.includes(role)) return 'verified';
    if (access.pending.includes(role) || demoSent.includes(role)) return 'pending';
    return access.rejected.includes(role) ? 'rejected' : 'none';
  };

  const openRequest = (role: AskedRole, title: string, again = false) => {
    setFailed(false);
    setNumber('');
    setNumberError(false);
    setAsking({ role, title, again });
  };
  const askRescuer = () => openRequest('rescuer', t('dash-core:requests.confirmTitle'));
  const becomeOwner = async () => {
    if (!user || isSending) return;
    setIsSending(true);
    try {
      const result = await requestRole(supabase, user.id, 'owner');
      // Already added, for example in another tab
      if (!result.success && result.code !== '23505') throw new Error(result.error);
      await refreshSession();
    } catch {
      showToast({ type: 'emergency', message: t('dash-core:requests.ownerFailed') });
    } finally {
      setIsSending(false);
    }
  };
  const askVet = () => openRequest('vet', t('dash-core:roles.doctor'));

  useEffect(() => {
    if (status !== 'ready' || asking || isSending) return;
    const next = chosen.find(
      (role) =>
        (role === 'doctor' || role === 'rescuer') &&
        !opened.current.has(role) &&
        stateOf(role) === 'none'
    );
    if (!next) return;
    opened.current.add(next);
    if (next === 'doctor') askVet();
    else askRescuer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, status, asking, isSending]);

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

  /** The rejected request behind a dashboard. A suspended role is not one: only we can undo that. */
  const rejectedRole = (key: DashboardKey): AskedRole | undefined => {
    const behind: AskedRole[] =
      key === 'rescuer' || key === 'shelter'
        ? [key]
        : key === 'doctor'
          ? ['vet', 'provider']
          : ['provider'];
    return behind.find((role) => roles.some((r) => r.role === role && r.status === 'rejected'));
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !asking || isSending) return;
    const value = number.trim();
    const isNeeded = asking.role === 'vet' || value !== '';
    if (isNeeded && !licenceNumberSchema.safeParse(value).success) {
      setNumberError(true);
      return;
    }
    setIsSending(true);
    setFailed(false);
    try {
      if (isLive) {
        const result = asking.again
          ? await reapplyForRole(supabase, asking.role, value)
          : await requestRole(supabase, user.id, asking.role, value);
        // Already asked, for example in another tab: reloading shows where that request stands
        if (!result.success && result.code !== '23505') {
          setFailed(true);
          return;
        }
        if (result.success) {
          showToast({ type: 'success', message: t('dash-core:requests.sent') });
        }
        setAsking(null);
        await refreshSession();
      } else {
        const key: DashboardKey = asking.role === 'vet' ? 'doctor' : asking.role;
        setDemoSent((sent) => [...sent, key]);
        setAsking(null);
      }
    } catch {
      setFailed(true);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <PageHeading title={t('dash-core:requests.title')} text={t(chosen.length > 0 ? 'dash-core:requests.chosenText' : 'dash-core:requests.text')} />

      <ul className="space-y-3">
        {[
          ...chosen,
          ...ROLES.filter(
            (role) =>
              !chosen.includes(role) && (!NOT_OFFERED.includes(role) || stateOf(role) !== 'none')
          ),
          // The roles of a demo cannot be changed
          ...(isLive ? (['consumer'] as const) : []),
        ].map((role) => {
          const state = stateOf(role);
          const roleName = t(`dash-core:roles.${role}`);
          const again = state === 'rejected' ? rejectedRole(role) : undefined;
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
                    again
                      ? 'dash-core:requests.againText'
                      : state === 'pending' || state === 'rejected'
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
              {again && (
                <Button variant="primary" onClick={() => openRequest(again, roleName, true)}>
                  {t('dash-core:requests.again')}
                </Button>
              )}
              {state === 'none' && role === 'consumer' && (
                <Button
                  variant="secondary"
                  isLoading={isSending}
                  onClick={() => void becomeOwner()}
                >
                  {t('dash-core:requests.becomeOwner')}
                </Button>
              )}
              {state === 'none' && role !== 'consumer' && (
                <div className="flex flex-wrap gap-2">
                  {(role === 'rescuer' || role === 'doctor') && (
                    <Button
                      variant="primary"
                      onClick={role === 'rescuer' ? askRescuer : askVet}
                    >
                      {t('dash-core:requests.apply')}
                    </Button>
                  )}
                  {role !== 'rescuer' && (
                    <Link href={`/${locale}${APPLY_PATH[role]}`} className={linkClass}>
                      {t(`dash-core:requests.${role === 'doctor' ? 'registerClinic' : 'register'}`)}
                    </Link>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Modal
        isOpen={asking !== null}
        onClose={() => !isSending && setAsking(null)}
        title={asking?.title}
      >
        {asking && (
          <form noValidate onSubmit={(event) => void send(event)} className="space-y-4">
            <p className="text-base text-content-secondary">
              {t(`dash-core:requests.${asking.role === 'rescuer' ? 'confirmText' : 'confirmOther'}`)}
            </p>
            <Input
              label={t(
                `dash-core:requests.number.${asking.role === 'vet' || asking.role === 'rescuer' ? asking.role : 'business'}`
              )}
              helperText={t('dash-core:requests.number.help')}
              error={numberError ? t('dash-core:requests.number.invalid') : undefined}
              value={number}
              onChange={(event) => {
                setNumber(event.target.value);
                setNumberError(false);
              }}
              required={asking.role === 'vet'}
              autoComplete="off"
            />
            {failed && (
              <p role="alert" className="text-base text-danger">
                {t('dash-core:requests.failed')}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAsking(null)}
                disabled={isSending}
              >
                {t('dash-core:requests.cancel')}
              </Button>
              <Button type="submit" variant="primary" isLoading={isSending}>
                {t('dash-core:requests.send')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
