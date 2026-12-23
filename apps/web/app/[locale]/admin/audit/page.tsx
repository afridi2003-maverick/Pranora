'use client';

/**
 * apps/web/app/[locale]/admin/audit/page.tsx
 * Task: ADM-4 — Audit Log & History
 * Owner: Afridi | Sprint: S6 (unblocked in S4)
 */

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Card, Chip, EmptyState, Modal, Button } from '@pranora/ui';
import { listAuditLogs, type AuditLogEntry } from '@pranora/api';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { hidePersonalData } from '../../../../lib/adminAudit';

const TABLE_FILTERS = [
  { key: 'all', labelBn: 'সকল টেবিল', labelEn: 'All Tables' },
  { key: 'user_roles', labelBn: 'ইউজার রোলস', labelEn: 'User Roles' },
  { key: 'providers', labelBn: 'প্রোভাইডার্স', labelEn: 'Providers' },
  { key: 'provider_documents', labelBn: 'ডকুমেন্টস', labelEn: 'Documents' },
  { key: 'app_config', labelBn: 'অ্যাপ কনফিগ', labelEn: 'App Config' },
];

const ACTION_FILTERS = [
  { key: 'all', labelBn: 'সকল অ্যাকশন', labelEn: 'All Actions' },
  { key: 'INSERT', labelBn: 'যুক্ত (INSERT)', labelEn: 'INSERT' },
  { key: 'UPDATE', labelBn: 'আপডেট (UPDATE)', labelEn: 'UPDATE' },
  { key: 'DELETE', labelBn: 'মুছে ফেলা (DELETE)', labelEn: 'DELETE' },
];

export default function AdminAuditPage() {
  const { locale } = useLocale();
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
    { empty: [], sample: [], deps: [tableFilter, actionFilter] }
  );

  const filteredLogs = logs.filter((log) => {
    const matchesTable = tableFilter === 'all' || log.table_name === tableFilter;
    const matchesAction = actionFilter === 'all' || log.action === actionFilter;
    return matchesTable && matchesAction;
  });

  function getActionBadge(action: string) {
    if (action === 'INSERT') return { label: action, type: 'confirmed' as const };
    if (action === 'UPDATE') return { label: action, type: 'pending' as const };
    return {
      label: action,
      type: 'neutral' as const,
      className: '!border-danger-line !bg-danger-soft !text-danger',
    };
  }

  return (
    <div className="min-h-screen bg-app-bg">
      {/* Header */}
      <div className="bg-app-card border-b border-stroke-subtle px-4 py-5">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-3 mb-1">
            <span className="text-2xl">📋</span>
            <h1 className="text-xl font-bold text-content-primary">
              {isBn ? 'অডিট লগ ও হিস্টোরি' : 'Audit Logs & History'}
            </h1>
          </div>
          <p className="text-sm text-content-secondary">
            {isBn
              ? 'কে, কখন, কোন তথ্যে কী পরিবর্তন করেছেন তার অপরিবর্তনীয় রেকর্ড'
              : 'Immutable record of who changed what, where, and when'}
          </p>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="max-w-4xl mx-auto px-4 pt-4 space-y-2">
        <div className="flex gap-2 flex-wrap items-center">
          <span className="text-xs font-semibold text-content-secondary uppercase mr-1">
            {isBn ? 'টেবিল:' : 'Table:'}
          </span>
          {TABLE_FILTERS.map((f) => (
            <Chip
              key={f.key}
              label={isBn ? f.labelBn : f.labelEn}
              variant="filter"
              isSelected={tableFilter === f.key}
              onSelect={() => setTableFilter(f.key)}
              className="cursor-pointer"
            />
          ))}
        </div>

        <div className="flex gap-2 flex-wrap items-center">
          <span className="text-xs font-semibold text-content-secondary uppercase mr-1">
            {isBn ? 'অ্যাকশন:' : 'Action:'}
          </span>
          {ACTION_FILTERS.map((f) => (
            <Chip
              key={f.key}
              label={isBn ? f.labelBn : f.labelEn}
              variant="filter"
              isSelected={actionFilter === f.key}
              onSelect={() => setActionFilter(f.key)}
              className="cursor-pointer"
            />
          ))}
        </div>
      </div>

      {/* Content List */}
      <div className="max-w-4xl mx-auto px-4 py-4 pb-24 space-y-4">
        <LoadGate state={loadState}>
        {filteredLogs.length === 0 ? (
          <EmptyState
            icon="📋"
            title={isBn ? 'কোনো অডিট রেকর্ড পাওয়া যায়নি' : 'No audit records found'}
            description={
              isBn
                ? 'নির্বাচিত ফিল্টারের সাথে কোনো রেকর্ড মেলেনি।'
                : 'No audit records match the selected filter.'
            }
          />
        ) : (
          filteredLogs.map((log) => {
            const badge = getActionBadge(log.action);
            return (
              <Card key={log.id} className="p-4 hover:shadow-sm transition">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Chip
                        label={badge.label}
                        variant="status"
                        statusType={badge.type}
                        className={badge.className}
                      />
                      <span className="font-mono text-xs font-semibold bg-app-elevated px-2 py-0.5 rounded text-content-primary">
                        {log.table_name}
                      </span>
                      {log.record_id && (
                        <span className="font-mono text-xs text-content-secondary truncate max-w-[150px]">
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
                        <span className="text-xs text-content-secondary ml-2">({log.ip_address})</span>
                      )}
                    </div>

                    <div className="text-xs text-content-secondary">
                      {new Date(log.created_at).toLocaleString(isBn ? 'bn-BD' : 'en-US')}
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedLog(log)}
                    className="self-end sm:self-center"
                  >
                    {isBn ? '🔍 বিবরণ দেখুন' : '🔍 View Diff'}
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
            <div className="text-xs font-mono bg-app-elevated p-2 rounded">
              <div>Table: {selectedLog.table_name}</div>
              <div>Action: {selectedLog.action}</div>
              <div>Timestamp: {selectedLog.created_at}</div>
            </div>

            {selectedLog.old_data && (
              <div>
                <h4 className="text-xs font-bold uppercase text-danger mb-1">
                  {isBn ? 'পূর্ববর্তী মান (Old Data):' : 'Previous Value (Old Data):'}
                </h4>
                <pre className="text-xs bg-danger-soft p-3 rounded border border-danger-line overflow-x-auto">
                  {JSON.stringify(hidePersonalData(selectedLog.old_data), null, 2)}
                </pre>
              </div>
            )}

            {selectedLog.new_data && (
              <div>
                <h4 className="text-xs font-bold uppercase text-accent mb-1">
                  {isBn ? 'নতুন মান (New Data):' : 'New Value (New Data):'}
                </h4>
                <pre className="text-xs bg-app-tinted p-3 rounded border border-stroke-medium overflow-x-auto">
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
    </div>
  );
}
