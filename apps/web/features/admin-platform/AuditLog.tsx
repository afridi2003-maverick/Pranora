'use client';

import React, { useId, useState } from 'react';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { Input } from '@pranora/ui';
import { AdminPager } from '@/components/AdminPager';
import { EmptyState, PageHeading } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { useAdminApi } from '@/hooks/useAdminApi';
import { AUDIT_ACTIONS, AUDIT_TABLES } from '@/lib/adminAudit';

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

const PAGE_SIZE = 25;
const NO_FILTERS = { actor: 'admins', action: '', table: '', from: '', to: '' };

/** Who changed what, for admins and super admins. */
export function AuditLog() {
  const { t, locale } = useLocale();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const text = (key: string) => t(`dash-admin:super.audit.${key}`);

  const [{ admins }] = useAdminApi<{
    admins: Array<{ id: string; full_name: string | null; email: string | null }>;
  }>('/api/superadmin/admins', { admins: [] });

  const query = new URLSearchParams({ ...filters, page: String(page), pageSize: String(PAGE_SIZE) });
  const [{ logs, total }, state] = useAdminApi<{ logs: AuditRow[]; total: number }>(
    `/api/superadmin/audit?${query}`,
    { logs: [], total: 0 }
  );

  const set = (key: keyof typeof NO_FILTERS) => (value: string) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const actionName = (action: string) =>
    (AUDIT_ACTIONS as readonly string[]).includes(action)
      ? t(`dash-admin:super.audit.actions.${action}`)
      : action;
  const tableName = (table: string) =>
    (AUDIT_TABLES as readonly string[]).includes(table)
      ? t(`dash-admin:super.audit.tables.${table}`)
      : table;

  return (
    <>
      <PageHeading title={text('title')} text={text('subtitle')} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Select
          label={text('who')}
          value={filters.actor}
          onChange={set('actor')}
          options={[
            ['admins', text('allAdmins')],
            ['', text('everyone')],
            ...admins.map((a): [string, string] => [
              a.id,
              a.full_name || a.email || a.id.slice(0, 8),
            ]),
          ]}
        />
        <Select
          label={text('what')}
          value={filters.action}
          onChange={set('action')}
          options={[
            ['', text('anyAction')],
            ...AUDIT_ACTIONS.map((a): [string, string] => [a, actionName(a)]),
          ]}
        />
        <Select
          label={text('where')}
          value={filters.table}
          onChange={set('table')}
          options={[
            ['', text('anyTable')],
            ...AUDIT_TABLES.map((a): [string, string] => [a, tableName(a)]),
          ]}
        />
        <Input
          type="date"
          label={text('from')}
          value={filters.from}
          max={filters.to || undefined}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('from')(e.target.value)}
        />
        <Input
          type="date"
          label={text('to')}
          value={filters.to}
          min={filters.from || undefined}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('to')(e.target.value)}
        />
      </div>

      <LoadGate state={state}>
        {logs.length === 0 ? (
          <EmptyState title={text('empty')} text={text('emptyText')} />
        ) : (
          <ul className="space-y-3">
            {logs.map((log) => {
              const reason = log.new_data?.reason;
              return (
                <li key={log.id} className="rounded-2xl border border-stroke-subtle bg-app-card p-4">
                  <p className="text-base font-semibold text-content-primary">
                    {actionName(log.action)} · {tableName(log.table_name)}
                  </p>
                  <p className="text-sm text-content-secondary">
                    {log.actor_name || log.actor_id?.slice(0, 8) || text('system')} ·{' '}
                    {formatDateTime(log.created_at, locale)}
                  </p>
                  {typeof reason === 'string' && (
                    <p className="mt-2 text-base text-content-primary">
                      {text('reason')}: {reason}
                    </p>
                  )}
                  <details className="mt-1">
                    <summary className="flex min-h-[48px] cursor-pointer items-center text-sm font-semibold text-accent">
                      {text('details')}
                    </summary>
                    <dl className="space-y-3 text-sm">
                      {log.record_id && (
                        <div>
                          <dt className="font-medium text-content-secondary">{text('record')}</dt>
                          <dd className="break-all font-mono text-content-primary">{log.record_id}</dd>
                        </div>
                      )}
                      <Change label={text('before')} data={log.old_data} />
                      <Change label={text('after')} data={log.new_data} />
                    </dl>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        <AdminPager
          page={page}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onChange={setPage}
        />
      </LoadGate>
    </>
  );
}

function Change({ label, data }: { label: string; data: Record<string, unknown> | null }) {
  if (!data) return null;
  return (
    <div>
      <dt className="font-medium text-content-secondary">{label}</dt>
      <dd>
        <pre className="mt-1 whitespace-pre-wrap break-all rounded-xl bg-app-elevated p-3 text-content-primary">
          {JSON.stringify(data, null, 2)}
        </pre>
      </dd>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-content-primary">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-[48px] w-full rounded-md border border-stroke-subtle bg-app-card px-3 text-base text-content-primary"
      >
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
