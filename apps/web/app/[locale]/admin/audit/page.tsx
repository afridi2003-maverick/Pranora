'use client';

/**
 * apps/web/app/[locale]/admin/audit/page.tsx
 * Task: ADM-4 — Audit Log & History
 * Owner: Afridi | Sprint: S6 (unblocked in S4)
 */

import React, { useState } from 'react';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { Card, Chip, Modal, Button } from '@pranora/ui';
import { listAuditLogs, type AuditLogEntry } from '@pranora/api';
import { useLiveData } from '../../../../hooks/useLiveData';
import { EmptyState, PageHeading } from '../../../../components/dashboard';
import { LoadGate } from '../../../../components/LoadGate';
import { demoAuditLogs } from '../../../../lib/demoAdmin';
import { AUDIT_ACTIONS, AUDIT_TABLES, hidePersonalData } from '../../../../lib/adminAudit';

export default function AdminAuditPage() {
  const { t, locale } = useLocale();
  const isBn = locale === 'bn';

  const [tableFilter, setTableFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const [logs, , loadState] = useLiveData<AuditLogEntry[]>(
    (client) =>
      listAuditLogs(client, {
        tableName: tableFilter === 'all' ? undefined : tableFilter,
        action: actionFilter === 'all' ? undefined : actionFilter,
        limit: 50,
      }),
    {
      empty: [],
      sample: () => demoAuditLogs(tableFilter, actionFilter),
      deps: [tableFilter, actionFilter],
    }
  );

  const filteredLogs = logs.filter((log) => {
    const matchesTable = tableFilter === 'all' || log.table_name === tableFilter;
    const matchesAction = actionFilter === 'all' || log.action === actionFilter;
    return matchesTable && matchesAction;
  });

  const actionName = (action: string) =>
    (AUDIT_ACTIONS as readonly string[]).includes(action)
      ? t(`dash-admin:super.audit.actions.${action}`)
      : action;
  const tableName = (table: string) =>
    (AUDIT_TABLES as readonly string[]).includes(table)
      ? t(`dash-admin:super.audit.tables.${table}`)
      : table;

  // Red only for what was taken away
  const isRemoval = (action: string) => /DELETE|REMOVE|REVOKE|SUSPEND/.test(action);

  return (
    <>
      <PageHeading
        title={isBn ? 'অডিট লগ' : 'Audit log'}
        text={
          isBn
            ? 'কে, কখন, কী বদলেছেন তার স্থায়ী রেকর্ড।'
            : 'A permanent record of who changed what, and when.'
        }
      />
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-content-secondary">
          {isBn ? 'কোথায়' : 'Where'}
          <select
            value={tableFilter}
            onChange={(e) => setTableFilter(e.target.value)}
            className="min-h-[48px] rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
          >
            <option value="all">{isBn ? 'সব জায়গা' : 'Everywhere'}</option>
            {AUDIT_TABLES.map((table) => (
              <option key={table} value={table}>
                {tableName(table)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-content-secondary">
          {isBn ? 'কী হয়েছে' : 'What'}
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="min-h-[48px] rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
          >
            <option value="all">{isBn ? 'সব' : 'All'}</option>
            {AUDIT_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {actionName(action)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-4">
        <LoadGate state={loadState}>
          {filteredLogs.length === 0 ? (
            <EmptyState title={isBn ? 'কোনো অডিট রেকর্ড পাওয়া যায়নি' : 'No audit records found'} />
          ) : (
            filteredLogs.map((log) => {
              return (
                <Card key={log.id} className="p-4 hover:shadow-sm transition">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Chip
                          label={actionName(log.action)}
                          variant="status"
                          statusType="neutral"
                          className={
                            isRemoval(log.action)
                              ? '!border-danger-line !bg-danger-soft !text-danger'
                              : undefined
                          }
                        />
                        <span className="text-sm font-semibold bg-app-elevated px-2 py-0.5 rounded text-content-primary">
                          {tableName(log.table_name)}
                        </span>
                        {log.record_id && (
                          <span className="font-mono text-sm text-content-secondary break-all">
                            id: {log.record_id}
                          </span>
                        )}
                      </div>

                      <div className="text-sm font-medium text-content-primary">
                        {isBn ? 'কর্তা:' : 'Actor:'}{' '}
                        <span className="font-semibold text-accent">
                          {log.actor_name ?? log.actor_id ?? 'System'}
                        </span>
                        {log.ip_address && (
                          <span className="text-sm text-content-secondary ml-2">
                            ({log.ip_address})
                          </span>
                        )}
                      </div>

                      <div className="text-sm text-content-secondary">
                        {formatDateTime(log.created_at, locale)}
                      </div>
                    </div>

                    <Button
                      variant="secondary"
                      onClick={() => setSelectedLog(log)}
                      className="self-end sm:self-center"
                    >
                      {isBn ? 'বিস্তারিত' : 'Details'}
                    </Button>
                  </div>
                </Card>
              );
            })
          )}
        </LoadGate>
      </div>

      {/* JSON Diff Details Modal */}
      {selectedLog && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedLog(null)}
          title={isBn ? 'অডিট পরিবর্তনের বিবরণ' : 'Audit Change Details'}
        >
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            <div className="text-sm font-mono bg-app-elevated p-2 rounded">
              <div>Table: {tableName(selectedLog.table_name)}</div>
              <div>Action: {actionName(selectedLog.action)}</div>
              <div>Timestamp: {selectedLog.created_at}</div>
            </div>

            {selectedLog.old_data && (
              <div>
                <h4 className="text-sm font-bold uppercase text-danger mb-1">
                  {isBn ? 'পূর্ববর্তী মান (Old Data):' : 'Previous Value (Old Data):'}
                </h4>
                <pre className="text-sm bg-danger-soft p-3 rounded border border-danger-line overflow-x-auto">
                  {JSON.stringify(hidePersonalData(selectedLog.old_data), null, 2)}
                </pre>
              </div>
            )}

            {selectedLog.new_data && (
              <div>
                <h4 className="text-sm font-bold uppercase text-accent mb-1">
                  {isBn ? 'নতুন মান (New Data):' : 'New Value (New Data):'}
                </h4>
                <pre className="text-sm bg-app-tinted p-3 rounded border border-stroke-medium overflow-x-auto">
                  {JSON.stringify(hidePersonalData(selectedLog.new_data), null, 2)}
                </pre>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button variant="ghost" onClick={() => setSelectedLog(null)}>
                {isBn ? 'বন্ধ করুন' : 'Close'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
