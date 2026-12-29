import React, { useState } from 'react';
import { View } from 'react-native';
import { formatDate, useLocale } from '@pranora/i18n';
import { emailSchema, passwordSchema } from '@pranora/validation';
import type { TypedSupabaseClient } from '@pranora/api';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadGate } from '../../components/LoadGate';
import { ReasonDialog } from '../../components/ReasonDialog';
import { AppSection, AppTextField } from '../../components/ui';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { ADMIN_ROLES, isAdminRole, type AdminRole } from '../../lib/adminLists';
import { toQuery, webApi, WebApiError } from '../../lib/web-api';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Choices, Notice, Page, Txt } from '../payments/kit';

const PATH = '/api/superadmin/admins';
const MIN_REASON = 10;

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

interface PendingChange {
  action: 'grant' | 'remove' | 'suspend' | 'restore';
  userId: string;
  name: string;
  role?: AdminRole;
}

const REFUSALS = [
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

function useTexts() {
  const { t } = useLocale();
  return {
    t,
    text: (key: string, params?: Record<string, string>) =>
      t(`dash-admin:super.admins.${key}`, params),
    /** Why the server refused, in words the person can act on. */
    explain: (problem: unknown) => {
      const code = problem instanceof WebApiError ? problem.code : null;
      return code && REFUSALS.includes(code)
        ? t(`dash-admin:refused.${code}`)
        : t('common:load.actionFailed');
    },
  };
}

const nameOf = (person: { full_name: string | null; email: string | null; id: string }) =>
  person.full_name || person.email || person.id.slice(0, 8);

/** Super admins add, suspend and remove admins. Every change is recorded by the server. */
export function AdminManagement() {
  const { t, text, explain } = useTexts();
  const { locale } = useLocale();
  const { user } = useSession();
  const [{ admins }, state] = useLiveData<{ admins: AdminAccount[] }>(
    (client) => webApi(client, PATH),
    { empty: { admins: [] }, sample: { admins: [] } }
  );
  const [change, setChange] = useState<PendingChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ask = (next: PendingChange) => {
    setNotice(null);
    setProblem(null);
    setChange(next);
  };

  const save = async (reason?: string) => {
    if (!change) return;
    const { action, userId, role } = change;
    setBusy(true);
    let done = text('saved');
    const { error } = await state.save(async (client) => {
      const { emailed } = await webApi<{ emailed?: boolean }>(client, PATH, {
        method: 'POST',
        body: { user_id: userId, action, role, reason },
      });
      if (action === 'grant') done = text(emailed ? 'addedEmailed' : 'addedNotEmailed');
    }, explain);
    setBusy(false);
    if (error && action !== 'grant') {
      // Stays open, so the reason is not lost
      setProblem(error);
      return;
    }
    setChange(null);
    setNotice(error ?? done);
  };

  const roleName = (role?: AdminRole) => (role ? t(`admin:users.role.${role}`) : '');
  const params = { name: change?.name ?? '', role: roleName(change?.role) };

  return (
    <Page title={text('title')} subtitle={text('subtitle')}>
      <Notice text={notice} />
      <AppSection title={text('current')}>
        <LoadGate state={state}>
          {admins.map((admin) => {
            const target = { userId: admin.id, name: nameOf(admin) };
            const isSelf = admin.id === user?.id;
            return (
              <Card key={admin.id}>
                <Txt size={16} bold>
                  {nameOf(admin) + (isSelf ? ` (${t('admin:users.you')})` : '')}
                </Txt>
                <Txt size={13} tone="textSecondary">
                  {[
                    admin.email,
                    admin.roles.map(roleName).join(', '),
                    admin.since && text('since', { date: formatDate(admin.since, locale) }),
                  ]
                    .filter(Boolean)
                    .join('\n')}
                </Txt>
                {!admin.active && (
                  <Txt bold tone="dangerText">
                    {text('suspended')}
                  </Txt>
                )}
                {isSelf ? (
                  <Txt size={13} tone="textSecondary">
                    {text('selfNote')}
                  </Txt>
                ) : (
                  <View style={{ gap: 8 }}>
                    <Btn
                      kind="secondary"
                      label={text(admin.active ? 'suspend' : 'restore')}
                      onPress={() =>
                        ask({ ...target, action: admin.active ? 'suspend' : 'restore' })
                      }
                    />
                    {admin.roles.map((role) => (
                      <Btn
                        key={role}
                        kind="secondary"
                        label={text('removeRole', { role: roleName(role) })}
                        onPress={() => ask({ ...target, action: 'remove', role })}
                      />
                    ))}
                  </View>
                )}
              </Card>
            );
          })}
        </LoadGate>
      </AppSection>

      <NewAdmin save={state.save} onDone={setNotice} />
      <FindUser
        selfId={user?.id}
        onChoose={(person, role) =>
          ask({ action: 'grant', userId: person.id, name: nameOf(person), role })
        }
      />

      {change?.action === 'grant' && (
        <ConfirmDialog
          title={text('confirm.grantTitle')}
          text={text('confirm.grantText', params)}
          confirmLabel={text('confirm.grant')}
          cancelLabel={t('dash-admin:reason.cancel')}
          busy={busy}
          onConfirm={() => void save()}
          onClose={() => setChange(null)}
        />
      )}
      {change && change.action !== 'grant' && (
        <ReasonDialog
          title={text(`confirm.${change.action}Title`)}
          text={text(`confirm.${change.action}Text`, params)}
          label={t('dash-admin:reason.label')}
          help={t('dash-admin:reason.help')}
          minLength={MIN_REASON}
          confirmLabel={text(`confirm.${change.action}`)}
          cancelLabel={t('dash-admin:reason.cancel')}
          danger={change.action !== 'restore'}
          busy={busy}
          error={problem}
          onConfirm={(reason) => void save(reason)}
          onClose={() => setChange(null)}
        />
      )}
    </Page>
  );
}

const EMPTY_ACCOUNT = { fullName: '', email: '', password: '', role: 'admin' as AdminRole };

/** Makes an account for someone who never signed up. */
function NewAdmin({
  save,
  onDone,
}: {
  save: LiveState['save'];
  onDone: (message: string) => void;
}) {
  const { t, text, explain } = useTexts();
  const [account, setAccount] = useState(EMPTY_ACCOUNT);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const change = (values: Partial<typeof EMPTY_ACCOUNT>) => {
    setAccount((current) => ({ ...current, ...values }));
    setErrors({});
    setProblem(null);
  };

  const submit = async () => {
    const email = account.email.trim();
    const found = {
      email: emailSchema.safeParse(email).success
        ? undefined
        : t('dash-admin:refused.email_invalid'),
      password: passwordSchema.safeParse(account.password).success
        ? undefined
        : t('dash-admin:refused.password_weak'),
    };
    setErrors(found);
    if (found.email || found.password) return;
    setIsSaving(true);
    let done = '';
    const { error } = await save(async (client) => {
      const { emailed } = await webApi<{ emailed?: boolean }>(client, PATH, {
        method: 'POST',
        body: { action: 'create', ...account, email },
      });
      done = text(emailed ? 'addedEmailed' : 'addedNotEmailed');
    }, explain);
    setIsSaving(false);
    setProblem(error ?? null);
    if (error) return;
    setAccount(EMPTY_ACCOUNT);
    onDone(done);
  };

  return (
    <AppSection title={text('create')}>
      <Card>
        <Txt tone="textSecondary">{text('createHelp')}</Txt>
        <AppTextField
          label={text('emailLabel')}
          value={account.email}
          onChangeText={(email) => change({ email })}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <AuthField
          password
          label={text('passwordLabel')}
          placeholder={t('auth:signup.passwordPlaceholder')}
          value={account.password}
          onChangeText={(password) => change({ password })}
          error={errors.password}
          autoComplete="new-password"
        />
        <AppTextField
          label={text('nameLabel')}
          value={account.fullName}
          onChangeText={(fullName) => change({ fullName })}
          maxLength={100}
        />
        <Txt bold>{text('roleLabel')}</Txt>
        <Choices
          value={account.role}
          onChange={(role) => change({ role })}
          options={ADMIN_ROLES.map((id) => ({ id, label: t(`admin:users.role.${id}`) }))}
        />
        {problem && <Txt tone="dangerText">{problem}</Txt>}
        <Btn
          label={text(isSaving ? 'creating' : 'createButton')}
          disabled={isSaving}
          onPress={() => void submit()}
        />
      </Card>
    </AppSection>
  );
}

/** Finds a registered person to make an admin. */
function FindUser({
  selfId,
  onChoose,
}: {
  selfId?: string;
  onChoose: (person: FoundUser, role: AdminRole) => void;
}) {
  const { t, text } = useTexts();
  const { supabase } = useSession();
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<FoundUser[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');

  const find = async (client: TypedSupabaseClient) => {
    setStatus('loading');
    try {
      const query = toQuery({ search: search.trim(), pageSize: 5 });
      const { users } = await webApi<{ users: FoundUser[] }>(client, `/api/admin/users?${query}`);
      setFound(users);
      setStatus('idle');
    } catch {
      setFound(null);
      setStatus('error');
    }
  };

  return (
    <AppSection title={text('add')}>
      <AppTextField
        label={text('searchLabel')}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Btn
        label={text(status === 'loading' ? 'searching' : 'search')}
        disabled={!supabase || status === 'loading' || search.trim().length < 3}
        onPress={() => supabase && void find(supabase)}
      />
      {status === 'error' && <Txt tone="dangerText">{t('common:load.failed')}</Txt>}
      {found?.length === 0 && (
        <Txt tone="textSecondary">{`${text('noneFound')}. ${text('noneFoundText')}`}</Txt>
      )}
      {found?.map((person) => {
        const held = person.roles
          .filter((row) => row.status === 'verified' && isAdminRole(row.role))
          .map((row) => row.role);
        const canAdd = person.id !== selfId && person.account_status === 'active';
        return (
          <Card key={person.id}>
            <Txt size={16} bold>
              {person.full_name || text('unnamed')}
            </Txt>
            {person.email ? (
              <Txt size={13} tone="textSecondary">
                {person.email}
              </Txt>
            ) : null}
            {canAdd ? (
              ADMIN_ROLES.filter((role) => !held.includes(role)).map((role) => (
                <Btn
                  key={role}
                  kind="secondary"
                  label={text('giveRole', { role: t(`admin:users.role.${role}`) })}
                  onPress={() => onChoose(person, role)}
                />
              ))
            ) : (
              <Txt size={13} tone="textSecondary">
                {text(person.id === selfId ? 'selfNote' : 'notActive')}
              </Txt>
            )}
          </Card>
        );
      })}
    </AppSection>
  );
}
