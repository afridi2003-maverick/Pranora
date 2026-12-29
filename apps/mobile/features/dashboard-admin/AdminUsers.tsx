import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { TypedSupabaseClient } from '@pranora/api';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { PickField } from '../../components/PickField';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import {
  ACCOUNT_STATUSES,
  isAdminRole,
  USER_ROLES,
  type AccountStatus,
} from '../../lib/adminLists';
import { toQuery, webApi } from '../../lib/web-api';
import { Btn, Card, Dialog, Notice, Page, StatusTag, Txt } from '../payments/kit';

const PAGE_SIZE = 15;
const NOBODY = { users: [], total: 0 };

interface AdminUser {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  account_status: AccountStatus;
  created_at: string;
  roles: Array<{ role: string; status: string }>;
}

type Question = 'suspended' | 'blocked' | 'delete';

/** Admins find people, and activate, suspend, block or delete their accounts. */
export function AdminUsers() {
  const { t, locale } = useLocale();
  const { user: me } = useSession();
  const text = (key: string, params?: Record<string, string>) => t(`admin:users.${key}`, params);

  const [typed, setTyped] = useState('');
  /** What is searched for: `typed`, once typing has stopped. */
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<AccountStatus | 'all'>('all');
  const [role, setRole] = useState<(typeof USER_ROLES)[number] | 'all'>('all');
  const [page, setPage] = useState(0);
  const [openUser, setOpenUser] = useState<AdminUser | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typed === search) return undefined;
    const timer = setTimeout(() => {
      setPage(0);
      setSearch(typed);
    }, 400);
    return () => clearTimeout(timer);
  }, [typed, search]);

  const query = toQuery({ page: page + 1, pageSize: PAGE_SIZE, search, status, role });
  const [{ users, total }, state] = useLiveData<{ users: AdminUser[]; total: number }>(
    (client) => webApi(client, `/api/admin/users?${query}`),
    { empty: NOBODY, sample: NOBODY, deps: [query] }
  );
  useStepBack(state.status, users.length, page, setPage);

  const nameOf = (person: AdminUser) => person.full_name || text('unnamed');
  const close = () => {
    setQuestion(null);
    setOpenUser(null);
  };

  const change = async (run: (client: TypedSupabaseClient) => Promise<unknown>) => {
    setBusy(true);
    const { error } = await state.save(async (client) => {
      await run(client);
    });
    setBusy(false);
    close();
    setNotice(error ?? text('saved'));
  };
  const setAccount = (person: AdminUser, account_status: AccountStatus) =>
    change((client) =>
      webApi(client, `/api/admin/users/${person.id}`, {
        method: 'PATCH',
        body: { account_status },
      })
    );

  return (
    <Page
      title={t('dash-admin:nav.users')}
      subtitle={text('total', { count: formatNumber(total, locale) })}
    >
      <Notice text={notice} />
      <AppTextField
        label={text('search')}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <PickField
        label={text('accountStatus')}
        value={status}
        onChange={(value) => {
          setPage(0);
          setStatus(value);
        }}
        options={(['all', ...ACCOUNT_STATUSES] as const).map((id) => ({
          id,
          label: id === 'all' ? text('allStatuses') : text(`status.${id}`),
        }))}
      />
      <PickField
        label={text('roleLabel')}
        value={role}
        onChange={(value) => {
          setPage(0);
          setRole(value);
        }}
        options={(['all', ...USER_ROLES] as const).map((id) => ({
          id,
          label: id === 'all' ? text('allRoles') : text(`role.${id}`),
        }))}
      />

      <LoadGate state={state}>
        {users.length === 0 && <Txt tone="textSecondary">{text('empty')}</Txt>}
        {users.map((person) => (
          <Card key={person.id}>
            <Txt size={16} bold>
              {nameOf(person) + (person.id === me?.id ? ` (${text('you')})` : '')}
            </Txt>
            <Txt size={13} tone="textSecondary">
              {[person.email, person.phone].filter(Boolean).join('\n') || '—'}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <StatusTag
                status={person.account_status === 'active' ? 'verified' : 'rejected'}
                label={text(`status.${person.account_status}`)}
              />
              {person.roles.map((held) => (
                <StatusTag
                  key={held.role}
                  status={held.status}
                  label={
                    text(`role.${held.role}`) +
                    (held.status === 'verified'
                      ? ''
                      : ` (${t(`admin:content.state.${held.status}`)})`)
                  }
                />
              ))}
            </View>
            <Btn
              kind="secondary"
              label={text('details')}
              onPress={() => {
                setNotice(null);
                setOpenUser(person);
              }}
            />
          </Card>
        ))}
        <Pager
          page={page}
          hasMore={(page + 1) * PAGE_SIZE < total}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onChange={setPage}
        />
      </LoadGate>

      {openUser && !question && (
        <Dialog title={nameOf(openUser)} onClose={close}>
          <Txt tone="textSecondary">
            {[
              openUser.email,
              openUser.phone,
              `ID: ${openUser.id}`,
              `${text('joined')}: ${formatDateTime(openUser.created_at, locale)}`,
              `${text('accountStatus')}: ${text(`status.${openUser.account_status}`)}`,
            ]
              .filter(Boolean)
              .join('\n')}
          </Txt>
          {openUser.roles.some((held) => isAdminRole(held.role)) ? (
            <Txt tone="textSecondary">{t('dash-admin:adminTargetNote')}</Txt>
          ) : (
            <>
              {openUser.account_status !== 'active' && (
                <Btn
                  label={text('activate')}
                  disabled={busy}
                  onPress={() => void setAccount(openUser, 'active')}
                />
              )}
              {openUser.account_status !== 'suspended' && (
                <Btn
                  kind="secondary"
                  label={text('suspend')}
                  disabled={busy}
                  onPress={() => setQuestion('suspended')}
                />
              )}
              {openUser.account_status !== 'blocked' && (
                <Btn
                  kind="secondary"
                  label={text('block')}
                  disabled={busy}
                  onPress={() => setQuestion('blocked')}
                />
              )}
              <Btn
                kind="danger"
                label={text('delete')}
                disabled={busy}
                onPress={() => setQuestion('delete')}
              />
            </>
          )}
          <Btn kind="secondary" label={text('back')} disabled={busy} onPress={close} />
        </Dialog>
      )}

      {openUser && question && question !== 'delete' && (
        <ConfirmDialog
          danger
          title={text(question === 'suspended' ? 'suspend' : 'block')}
          text={text(question === 'suspended' ? 'confirmSuspend' : 'confirmBlock', {
            name: openUser.full_name || openUser.email || openUser.phone || '—',
          })}
          confirmLabel={text(question === 'suspended' ? 'suspend' : 'block')}
          cancelLabel={text('back')}
          busy={busy}
          onConfirm={() => void setAccount(openUser, question)}
          onClose={() => setQuestion(null)}
        />
      )}
      {openUser && question === 'delete' && (
        <ConfirmDialog
          danger
          title={text('deleteTitle')}
          text={`${openUser.full_name || openUser.email || openUser.phone || openUser.id}\n\n${text('deleteWarning')}`}
          confirmLabel={text('delete')}
          cancelLabel={text('back')}
          busy={busy}
          onConfirm={() =>
            void change((client) =>
              webApi(client, `/api/admin/users/${openUser.id}`, { method: 'DELETE' })
            )
          }
          onClose={() => setQuestion(null)}
        />
      )}
    </Page>
  );
}
