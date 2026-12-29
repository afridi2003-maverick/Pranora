'use client';

import React, { useState } from 'react';
import { formatDate, useLocale } from '@pranora/i18n';
import { Button, ConfirmModal, Input, Select } from '@pranora/ui';
import { emailSchema, passwordSchema } from '@pranora/validation';
import { DashboardSection, EmptyState, PageHeading, ReasonDialog } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { useToast } from '@/components/ToastProvider';
import { useAdminApi } from '@/hooks/useAdminApi';
import { useSession } from '@/hooks/useSession';
import { PasswordField } from '@/features/auth/PasswordField';
import { ADMIN_ROLES, isAdminRole, type AdminRole } from '@/lib/adminRoles';

interface AdminAccount {
  id: string;
  full_name: string | null;
  email: string | null;
  active: boolean;
  since: string | null;
  roles: AdminRole[];
}

interface FoundUser {
  id: string;
  full_name: string | null;
  email: string | null;
  account_status: string;
  roles: Array<{ role: string; status: string }>;
}

type Action = 'grant' | 'remove' | 'suspend' | 'restore';

interface PendingChange {
  action: Action;
  userId: string;
  name: string;
  role?: AdminRole;
}

const KNOWN_REFUSALS = [
  'only_superadmin',
  'cannot_change_self',
  'last_superadmin',
  'reason_required',
  'user_not_found',
  'role_not_found',
  'account_not_active',
  'email_invalid',
  'email_taken',
  'password_weak',
  'too_many',
];

export default function AdminManagementPage() {
  const { t, locale } = useLocale();
  const { authFetch, user } = useSession();
  const { showToast } = useToast();
  const [{ admins }, state] = useAdminApi<{ admins: AdminAccount[] }>('/api/superadmin/admins', {
    admins: [],
  });
  const [change, setChange] = useState<PendingChange | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-admin:super.admins.${key}`, params);

  const nameOf = (person: { full_name: string | null; email: string | null; id: string }) =>
    person.full_name || person.email || person.id.slice(0, 8);

  const save = async (reason?: string): Promise<string | null> => {
    if (!change) return null;
    try {
      const res = await authFetch('/api/superadmin/admins', {
        method: 'POST',
        body: JSON.stringify({
          user_id: change.userId,
          action: change.action,
          role: change.role,
          reason,
        }),
      });
      if (!res.ok) {
        const { code } = await res.json().catch(() => ({ code: undefined }));
        return KNOWN_REFUSALS.includes(code)
          ? t(`dash-admin:refused.${code}`)
          : t('common:load.actionFailed');
      }
      const { emailed } = await res.json().catch(() => ({ emailed: undefined }));
      const isAdded = change.action === 'grant';
      showToast({
        type: 'success',
        message: text(isAdded ? (emailed ? 'addedEmailed' : 'addedNotEmailed') : 'saved'),
      });
    } catch {
      return t('common:load.actionFailed');
    }
    setChange(null);
    state.reload();
    return null;
  };

  const add = async () => {
    setIsAdding(true);
    const problem = await save();
    setIsAdding(false);
    if (!problem) return;
    setChange(null);
    showToast({ type: 'warning', message: problem });
  };

  const roleName = (role?: AdminRole) => (role ? t(`admin:users.role.${role}`) : '');

  return (
    <>
      <PageHeading title={text('title')} text={text('subtitle')} />

      <LoadGate state={state}>
        <DashboardSection title={text('current')}>
          <ul className="space-y-3">
            {admins.map((admin) => {
              const isSelf = admin.id === user?.id;
              const target = { userId: admin.id, name: nameOf(admin) };
              return (
                <li
                  key={admin.id}
                  className="space-y-3 rounded-2xl border border-stroke-subtle bg-app-card p-4"
                >
                  <div>
                    <p className="text-base font-semibold text-content-primary">
                      {nameOf(admin)}
                      {isSelf && ` (${t('admin:users.you')})`}
                    </p>
                    {admin.email && (
                      <p className="break-all text-sm text-content-secondary">{admin.email}</p>
                    )}
                    <p className="text-sm text-content-secondary">
                      {admin.roles.map(roleName).join(', ')}
                      {admin.since && ` · ${text('since', { date: formatDate(admin.since, locale) })}`}
                    </p>
                    {!admin.active && (
                      <p className="mt-1 text-sm font-semibold text-warning">{text('suspended')}</p>
                    )}
                  </div>
                  {isSelf ? (
                    <p className="text-sm text-content-secondary">{text('selfNote')}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setChange({ ...target, action: admin.active ? 'suspend' : 'restore' })
                        }
                      >
                        {text(admin.active ? 'suspend' : 'restore')}
                      </Button>
                      {admin.roles.map((role) => (
                        <Button
                          key={role}
                          variant="secondary"
                          onClick={() => setChange({ ...target, action: 'remove', role })}
                        >
                          {text('removeRole', { role: roleName(role) })}
                        </Button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </DashboardSection>
      </LoadGate>

      <NewAdmin onCreated={state.reload} />

      <AddAdmin
        onChoose={(person, role) =>
          setChange({ action: 'grant', userId: person.id, name: nameOf(person), role })
        }
        selfId={user?.id}
      />

      <ConfirmModal
        isOpen={change?.action === 'grant'}
        onClose={() => setChange(null)}
        onConfirm={add}
        loading={isAdding}
        variant="primary"
        title={text('confirm.grantTitle')}
        message={text('confirm.grantText', {
          name: change?.name ?? '',
          role: roleName(change?.role),
        })}
        confirmLabel={text('confirm.grant')}
        cancelLabel={t('dash-admin:reason.cancel')}
      />

      {change && change.action !== 'grant' && (
        <ReasonDialog
          title={text(`confirm.${change.action}Title`)}
          text={text(`confirm.${change.action}Text`, {
            name: change.name,
            role: roleName(change.role),
          })}
          confirmLabel={text(`confirm.${change.action}`)}
          danger={change.action === 'remove' || change.action === 'suspend'}
          onConfirm={save}
          onClose={() => setChange(null)}
        />
      )}
    </>
  );
}

interface NewAccount {
  fullName: string;
  email: string;
  password: string;
  role: AdminRole;
}

const EMPTY_ACCOUNT: NewAccount = { fullName: '', email: '', password: '', role: 'admin' };

/** Makes an account for someone who never signed up. */
function NewAdmin({ onCreated }: { onCreated: () => void }) {
  const { t } = useLocale();
  const { authFetch } = useSession();
  const { showToast } = useToast();
  const [account, setAccount] = useState(EMPTY_ACCOUNT);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-admin:super.admins.${key}`, params);

  const change = (values: Partial<NewAccount>) => {
    setAccount((current) => ({ ...current, ...values }));
    setErrors({});
    setProblem(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = {
      email: emailSchema.safeParse(account.email).success
        ? undefined
        : t('dash-admin:refused.email_invalid'),
      password: passwordSchema.safeParse(account.password).success
        ? undefined
        : t('dash-admin:refused.password_weak'),
    };
    setErrors(found);
    if (found.email) document.getElementById('new-admin-email')?.focus();
    else if (found.password) document.getElementById('new-admin-password')?.focus();
    else {
      setIsSaving(true);
      setProblem(await create());
      setIsSaving(false);
    }
  };

  const create = async (): Promise<string | null> => {
    try {
      const res = await authFetch('/api/superadmin/admins', {
        method: 'POST',
        body: JSON.stringify({ action: 'create', ...account }),
      });
      if (!res.ok) {
        const { code } = await res.json().catch(() => ({ code: undefined }));
        return KNOWN_REFUSALS.includes(code)
          ? t(`dash-admin:refused.${code}`)
          : t('common:load.actionFailed');
      }
      const { emailed } = await res.json();
      showToast({ type: 'success', message: text(emailed ? 'addedEmailed' : 'addedNotEmailed') });
    } catch {
      return t('common:load.actionFailed');
    }
    setAccount(EMPTY_ACCOUNT);
    onCreated();
    return null;
  };

  return (
    <DashboardSection title={text('create')}>
      <p className="text-base text-content-secondary">{text('createHelp')}</p>
      <form onSubmit={submit} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <Input
          id="new-admin-email"
          type="email"
          label={text('emailLabel')}
          value={account.email}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            change({ email: event.target.value })
          }
          error={errors.email}
          required
          autoComplete="off"
        />
        <PasswordField
          id="new-admin-password"
          label={text('passwordLabel')}
          placeholder={t('auth:signup.passwordPlaceholder')}
          autoComplete="new-password"
          value={account.password}
          onChange={(password) => change({ password })}
          error={errors.password}
        />
        <Input
          label={text('nameLabel')}
          value={account.fullName}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            change({ fullName: event.target.value })
          }
          maxLength={100}
          autoComplete="off"
        />
        <Select
          label={text('roleLabel')}
          value={account.role}
          onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
            change({ role: event.target.value as AdminRole })
          }
          options={ADMIN_ROLES.map((role) => ({ value: role, label: t(`admin:users.role.${role}`) }))}
        />
        <div className="space-y-3 sm:col-span-2">
          {problem && (
            <p role="alert" className="text-base text-danger">
              {problem}
            </p>
          )}
          <Button type="submit" disabled={isSaving}>
            {text(isSaving ? 'creating' : 'createButton')}
          </Button>
        </div>
      </form>
    </DashboardSection>
  );
}

function AddAdmin({
  onChoose,
  selfId,
}: {
  onChoose: (person: FoundUser, role: AdminRole) => void;
  selfId?: string;
}) {
  const { t } = useLocale();
  const { authFetch } = useSession();
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<FoundUser[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-admin:super.admins.${key}`, params);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (search.trim().length < 3) return;
    setStatus('loading');
    try {
      const query = new URLSearchParams({ search: search.trim(), pageSize: '5' });
      const res = await authFetch(`/api/admin/users?${query}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setFound(data.users ?? []);
      setStatus('idle');
    } catch {
      setFound(null);
      setStatus('error');
    }
  };

  return (
    <DashboardSection title={text('add')}>
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Input
          label={text('searchLabel')}
          value={search}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
          minLength={3}
          required
          autoComplete="off"
        />
        <Button type="submit" disabled={status === 'loading'} className="shrink-0">
          {text(status === 'loading' ? 'searching' : 'search')}
        </Button>
      </form>
      {status === 'error' && (
        <p role="alert" className="text-base text-danger">
          {t('common:load.failed')}
        </p>
      )}
      {found?.length === 0 && <EmptyState title={text('noneFound')} text={text('noneFoundText')} />}
      {found && found.length > 0 && (
        <ul className="space-y-3">
          {found.map((person) => {
            const held = person.roles
              .filter((r) => r.status === 'verified' && isAdminRole(r.role))
              .map((r) => r.role);
            const canAdd = person.id !== selfId && person.account_status === 'active';
            return (
              <li
                key={person.id}
                className="space-y-3 rounded-2xl border border-stroke-subtle bg-app-card p-4"
              >
                <div>
                  <p className="text-base font-semibold text-content-primary">
                    {person.full_name || text('unnamed')}
                  </p>
                  {person.email && (
                    <p className="break-all text-sm text-content-secondary">{person.email}</p>
                  )}
                </div>
                {canAdd ? (
                  <div className="flex flex-wrap gap-2">
                    {ADMIN_ROLES.filter((role) => !held.includes(role)).map((role) => (
                      <Button key={role} variant="secondary" onClick={() => onChoose(person, role)}>
                        {text('giveRole', { role: t(`admin:users.role.${role}`) })}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-content-secondary">
                    {text(person.id === selfId ? 'selfNote' : 'notActive')}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </DashboardSection>
  );
}
