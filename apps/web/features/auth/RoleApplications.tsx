'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import {
  Button,
  Card,
  Chip,
  HousePlus,
  Input,
  Modal,
  PawPrint,
  Siren,
  Stethoscope,
  Store,
  type ChipProps,
  type LucideIcon,
} from '@pranora/ui';
import { reapplyForRole, requestRole } from '@pranora/api';
import type { UserRole, VerificationStatus } from '@pranora/types';
import { licenceNumberSchema } from '@pranora/validation';
import { IconTile } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useSession } from '../../hooks/useSession';

type RoleKey = Extract<UserRole, 'owner' | 'rescuer' | 'vet' | 'shelter' | 'provider'>;

/** Shelters and businesses register with their details; that form also asks for the role. */
const ROLES: { role: RoleKey; Icon: LucideIcon; form?: string }[] = [
  { role: 'owner', Icon: PawPrint },
  { role: 'rescuer', Icon: Siren },
  { role: 'vet', Icon: Stethoscope },
  { role: 'shelter', Icon: HousePlus, form: 'shelter/onboarding' },
  { role: 'provider', Icon: Store, form: 'provider/onboarding' },
];

const STATUS: Record<VerificationStatus, { key: string; tone: ChipProps['statusType'] }> = {
  draft: { key: 'pending', tone: 'pending' },
  pending: { key: 'pending', tone: 'pending' },
  verified: { key: 'verified', tone: 'completed' },
  rejected: { key: 'rejected', tone: 'neutral' },
  suspended: { key: 'suspended', tone: 'neutral' },
};

const linkClass =
  'inline-flex min-h-[48px] items-center rounded-pill border-2 border-stroke-active px-5 text-base font-medium text-accent hover:bg-app-tinted';

/** Shows which roles a person holds and lets them apply for more. An admin approves each one. */
export function RoleApplications() {
  const { t, locale } = useLocale();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-core:apply.${key}`, params);
  const { supabase, user, roles, rolesStatus, isLive, isLoading, isAuthenticated, refreshSession } =
    useSession();
  const { showToast } = useToast();
  const [applying, setApplying] = useState<RoleKey | null>(null);
  const [number, setNumber] = useState('');
  const [numberError, setNumberError] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Demo only: a demo saves nothing. */
  const [demoPending, setDemoPending] = useState<RoleKey[]>([]);

  const statusOf = (role: RoleKey): VerificationStatus | null => {
    if (role === 'owner') return 'verified';
    if (demoPending.includes(role)) return 'pending';
    return roles.find((r) => r.role === role)?.status ?? null;
  };

  function open(role: RoleKey) {
    setNumber('');
    setNumberError(false);
    setApplying(role);
  }

  async function apply(event: React.FormEvent) {
    event.preventDefault();
    if (!applying || !user || saving) return;
    const value = number.trim();
    const isNeeded = applying === 'vet' || value !== '';
    if (isNeeded && !licenceNumberSchema.safeParse(value).success) {
      setNumberError(true);
      return;
    }
    setSaving(true);
    try {
      if (isLive) {
        const result =
          statusOf(applying) === 'rejected'
            ? await reapplyForRole(supabase, applying, value)
            : await requestRole(supabase, user.id, applying, value);
        if (!result.success) throw new Error(result.error);
        await refreshSession();
      } else {
        setDemoPending((prev) => [...prev, applying]);
      }
      showToast({ type: 'success', message: text('sent') });
    } catch (err) {
      console.error('Role application was not saved', err);
      showToast({ type: 'warning', message: t('common:load.actionFailed') });
    } finally {
      setSaving(false);
      setApplying(null);
    }
  }

  const status =
    !isLoading && !isAuthenticated ? 'signedOut' : isLoading && !saving ? 'loading' : rolesStatus;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">{text('title')}</h1>
        <p className="text-base text-content-secondary">{text('intro')}</p>
      </header>

      <LoadGate state={{ status, reload: () => void refreshSession() }}>
        <ul className="space-y-3">
          {ROLES.map(({ role, Icon, form }) => {
            const held = statusOf(role);
            return (
              <li key={role}>
                <Card className="flex flex-col gap-4 border-stroke-subtle p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <IconTile Icon={Icon} />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-content-primary">
                          {text(`roles.${role}.name`)}
                        </h2>
                        {held && (
                          <Chip
                            variant="status"
                            statusType={STATUS[held].tone}
                            label={text(`status.${STATUS[held].key}`)}
                          />
                        )}
                      </div>
                      <p className="text-base text-content-secondary">
                        {text(`roles.${role}.text`)}
                      </p>
                      {(held === 'rejected' || held === 'suspended') && (
                        <p className="text-base text-content-primary">
                          {text(held === 'rejected' ? 'contact' : 'suspendedText')}
                        </p>
                      )}
                    </div>
                  </div>
                  {!held &&
                    (form ? (
                      <Link href={`/${locale}/${form}`} className={linkClass}>
                        {text('register')}
                        <span className="sr-only">: {text(`roles.${role}.name`)}</span>
                      </Link>
                    ) : (
                      <Button variant="secondary" onClick={() => open(role)}>
                        {text('apply')}
                        <span className="sr-only">: {text(`roles.${role}.name`)}</span>
                      </Button>
                    ))}
                  {held === 'rejected' && (
                    <Button variant="secondary" onClick={() => open(role)}>
                      {text('again')}
                      <span className="sr-only">: {text(`roles.${role}.name`)}</span>
                    </Button>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
        <Link href={`/${locale}/dashboard`} className={linkClass}>
          {t('dash-core:gate.openConsumer')}
        </Link>
      </LoadGate>

      <Modal
        isOpen={applying !== null}
        onClose={() => !saving && setApplying(null)}
        title={applying ? text(`roles.${applying}.name`) : ''}
      >
        {applying && (
          <form noValidate onSubmit={(event) => void apply(event)} className="space-y-4">
            <p className="text-base text-content-secondary">{text('confirm')}</p>
            <Input
              label={text(
                `number.${applying === 'vet' || applying === 'rescuer' ? applying : 'business'}`
              )}
              helperText={text('number.help')}
              error={numberError ? text('number.invalid') : undefined}
              value={number}
              onChange={(event) => {
                setNumber(event.target.value);
                setNumberError(false);
              }}
              required={applying === 'vet'}
              autoComplete="off"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => setApplying(null)}
              >
                {text('cancel')}
              </Button>
              <Button type="submit" isLoading={saving}>
                {text('send')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </main>
  );
}
