import React, { useState } from 'react';
import { formatDateTime, toAsciiDigits, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { PickField } from '../../components/PickField';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { AUDIT_ACTIONS, AUDIT_TABLES } from '../../lib/adminLists';
import { toQuery, webApi } from '../../lib/web-api';
import { Btn, Card, Dialog, Page, Txt } from '../payments/kit';

const PAGE_SIZE = 25;
const NOTHING = { logs: [], total: 0 };
const NO_FILTERS = { actor: 'admins', action: '', table: '' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

interface AuditRow {
  id: number;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

interface Person {
  id: string;
  full_name: string | null;
  email: string | null;
}

/** Who changed what, and when. The server hides personal details in the records. */
export function SuperAudit() {
  const { t, locale } = useLocale();
  const text = (key: string) => t(`dash-admin:super.audit.${key}`);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [days, setDays] = useState({ from: '', to: '' });
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<AuditRow | null>(null);

  const [{ admins }] = useLiveData<{ admins: Person[] }>(
    (client) => webApi(client, '/api/superadmin/admins'),
    { empty: { admins: [] }, sample: { admins: [] } }
  );

  /** A date counts once it is written in full. */
  const day = (value: string) => {
    const plain = toAsciiDigits(value.trim());
    return DAY.test(plain) ? plain : '';
  };
  const query = toQuery({
    ...filters,
    from: day(days.from),
    to: day(days.to),
    page: page + 1,
    pageSize: PAGE_SIZE,
  });
  const [{ logs, total }, state] = useLiveData<{ logs: AuditRow[]; total: number }>(
    (client) => webApi(client, `/api/superadmin/audit?${query}`),
    { empty: NOTHING, sample: NOTHING, deps: [query] }
  );
  useStepBack(state.status, logs.length, page, setPage);

  const set = (key: keyof typeof NO_FILTERS) => (value: string) => {
    setPage(0);
    setFilters((current) => ({ ...current, [key]: value }));
  };
  /** A name we have no text for is shown as it is. */
  const nameOf = (group: 'actions' | 'tables', value: string) => {
    const key = `dash-admin:super.audit.${group}.${value}`;
    const name = t(key);
    return name.endsWith(value) ? value : name;
  };
  const titleOf = (log: AuditRow) =>
    `${nameOf('actions', log.action)} · ${nameOf('tables', log.table_name)}`;
  const whoAndWhen = (log: AuditRow) =>
    `${log.actor_name || log.actor_id?.slice(0, 8) || text('system')} · ${formatDateTime(log.created_at, locale)}`;

  const dayField = (name: keyof typeof days) => ({
    label: text(name),
    helperText: text('dateHelp'),
    value: days[name],
    maxLength: 10,
    onChangeText: (value: string) => {
      setPage(0);
      setDays((current) => ({ ...current, [name]: value }));
    },
  });

  return (
    <Page title={text('title')} subtitle={text('subtitle')}>
      <PickField
        label={text('who')}
        value={filters.actor}
        onChange={set('actor')}
        options={[
          { id: 'admins', label: text('allAdmins') },
          { id: '', label: text('everyone') },
          ...admins.map(({ id, full_name, email }) => ({
            id,
            label: full_name || email || id.slice(0, 8),
          })),
        ]}
      />
      <PickField
        label={text('what')}
        value={filters.action}
        onChange={set('action')}
        options={[
          { id: '', label: text('anyAction') },
          ...AUDIT_ACTIONS.map((id) => ({ id: id as string, label: nameOf('actions', id) })),
        ]}
      />
      <PickField
        label={text('where')}
        value={filters.table}
        onChange={set('table')}
        options={[
          { id: '', label: text('anyTable') },
          ...AUDIT_TABLES.map((id) => ({ id: id as string, label: nameOf('tables', id) })),
        ]}
      />
      <AppTextField {...dayField('from')} />
      <AppTextField {...dayField('to')} />

      <LoadGate state={state}>
        {logs.length === 0 && (
          <Txt tone="textSecondary">{`${text('empty')}. ${text('emptyText')}`}</Txt>
        )}
        {logs.map((log) => {
          const reason = log.new_data?.reason;
          return (
            <Card key={log.id}>
              <Txt bold>{titleOf(log)}</Txt>
              <Txt size={13} tone="textSecondary">
                {whoAndWhen(log)}
              </Txt>
              {typeof reason === 'string' && <Txt>{`${text('reason')}: ${reason}`}</Txt>}
              <Btn kind="secondary" label={text('details')} onPress={() => setOpen(log)} />
            </Card>
          );
        })}
        <Pager
          page={page}
          hasMore={(page + 1) * PAGE_SIZE < total}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onChange={setPage}
        />
      </LoadGate>

      {open && (
        <Dialog title={titleOf(open)} onClose={() => setOpen(null)}>
          <Txt tone="textSecondary">{whoAndWhen(open)}</Txt>
          {open.record_id && <Txt size={13}>{`${text('record')}: ${open.record_id}`}</Txt>}
          {open.old_data && (
            <Txt size={13}>{`${text('before')}\n${JSON.stringify(open.old_data, null, 2)}`}</Txt>
          )}
          {open.new_data && (
            <Txt size={13}>{`${text('after')}\n${JSON.stringify(open.new_data, null, 2)}`}</Txt>
          )}
          <Btn kind="secondary" label={t('admin:actions.close')} onPress={() => setOpen(null)} />
        </Dialog>
      )}
    </Page>
  );
}
