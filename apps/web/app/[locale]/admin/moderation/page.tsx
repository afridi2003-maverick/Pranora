'use client';

/**
 * apps/web/app/[locale]/admin/moderation/page.tsx
 * Task: ADM-2 — Admin Content Moderation & Abuse Prevention
 * Owner: Afridi | Sprint: S5
 */

import React, { useState } from 'react';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Modal } from '@pranora/ui';
import {
  getModerationQueueCount,
  listContentReports,
  moderateContent,
  type ContentReportItem,
  type ModerationAction,
} from '@pranora/api';
import type { ModerationStatus, ReportTarget } from '@pranora/types';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { useStepBack } from '../../../../hooks/useStepBack';
import { EmptyState, FilterTabs, PageHeading } from '../../../../components/dashboard';
import { PagerButtons } from '../../../../features/provider/PagerButtons';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';
import { demoState, updateDemoRow } from '../../../../lib/demoAdmin';

const TARGET_NAMES: Record<ReportTarget, { bn: string; en: string }> = {
  adoption_listing: { bn: 'অ্যাডপশন লিস্টিং', en: 'Adoption Listing' },
  animal_report: { bn: 'উদ্ধার রিপোর্ট', en: 'Rescue Report' },
  provider: { bn: 'ক্লিনিক / সেবা কেন্দ্র', en: 'Clinic / Provider' },
  user: { bn: 'ব্যবহারকারী প্রোফাইল', en: 'User Account' },
  review: { bn: 'রিভিউ / মন্তব্য', en: 'Review' },
};

const REASON_LABELS: Record<
  string,
  { bn: string; en: string; type: 'emergency' | 'pending' | 'confirmed' | 'neutral' }
> = {
  fake: { bn: 'ভুয়া লিস্টিং', en: 'Fake Listing', type: 'emergency' },
  scam: { bn: 'আর্থিক জালিয়াতি', en: 'Fraud / Scam', type: 'emergency' },
  animal_cruelty: { bn: 'প্রাণী নির্যাতন', en: 'Animal Cruelty', type: 'emergency' },
  abusive: { bn: 'হয়রানিমূলক আচরণ', en: 'Abusive Behavior', type: 'pending' },
  inaccurate_info: { bn: 'ভুল ক্লিনিক তথ্য', en: 'Inaccurate Info', type: 'confirmed' },
  spam: { bn: 'স্প্যাম / বিজ্ঞাপন', en: 'Spam Content', type: 'neutral' },
  duplicate: { bn: 'প্রতিলিপি', en: 'Duplicate', type: 'neutral' },
  other: { bn: 'অন্যান্য', en: 'Other', type: 'neutral' },
};

const PAGE_SIZE = 20;

interface ModerationData {
  reports: ContentReportItem[];
  hasMore: boolean;
  /** Every report by status, whatever the filters show. */
  counts: Awaited<ReturnType<typeof getModerationQueueCount>>;
}

export default function AdminModerationPage() {
  const { t, locale } = useLocale();
  const isBn = locale === 'bn';
  const { supabase, isLive } = useSession();

  const [statusTab, setStatusTab] = useState<ModerationStatus | 'all'>('open');
  const [targetFilter, setTargetFilter] = useState<ReportTarget | 'all'>('all');
  const [page, setPage] = useState(0);
  const [{ reports, hasMore, counts }, , loadState] = useLiveData<ModerationData>(
    async (client) => {
      const [found, counts] = await Promise.all([
        listContentReports(client, {
          status: statusTab,
          targetType: targetFilter,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        }),
        getModerationQueueCount(client),
      ]);
      return {
        reports: found.reports,
        hasMore: found.count > (page + 1) * PAGE_SIZE,
        counts,
      };
    },
    {
      empty: {
        reports: [],
        hasMore: false,
        counts: { open: 0, actioned: 0, dismissed: 0, total: 0 },
      },
      sample: () => {
        const all = demoState().reports;
        const matching = all.filter(
          (r) =>
            (statusTab === 'all' || r.status === statusTab) &&
            (targetFilter === 'all' || r.target_type === targetFilter)
        );
        const having = (status: ModerationStatus) => all.filter((r) => r.status === status).length;
        return {
          reports: matching.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
          hasMore: matching.length > (page + 1) * PAGE_SIZE,
          counts: {
            open: having('open'),
            actioned: having('actioned'),
            dismissed: having('dismissed'),
            total: all.length,
          },
        };
      },
      deps: [statusTab, targetFilter, page],
    }
  );
  useStepBack(loadState.status, reports.length, page, setPage);
  const [selectedReport, setSelectedReport] = useState<ContentReportItem | null>(null);
  const [actionType, setActionType] = useState<ModerationAction>('removed');
  const [moderatorNotes, setModeratorNotes] = useState('');
  const [blockUserChecked, setBlockUserChecked] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const { showToast: addToast } = useToast();
  const showToast = (message: string, kind: 'success' | 'error') =>
    addToast({ type: kind === 'error' ? 'warning' : kind, message });

  const count = (value: number) => formatNumber(value, locale);

  function openActionModal(report: ContentReportItem, action: ModerationAction) {
    setSelectedReport(report);
    setActionType(action);
    setModeratorNotes('');
    setBlockUserChecked(action === 'user_blocked');
  }

  async function handleExecuteModeration() {
    if (!selectedReport) return;
    setActionLoading(true);

    try {
      if (isLive) {
        await moderateContent(supabase, {
          reportId: selectedReport.id,
          action: actionType,
          notes: moderatorNotes || undefined,
          blockUser: blockUserChecked,
        });
      }

      const newStatus: ModerationStatus = actionType === 'dismissed' ? 'dismissed' : 'actioned';

      const change = {
        status: newStatus,
        action_taken: actionType,
        moderator_notes: moderatorNotes || null,
        resolved_at: new Date().toISOString(),
      };
      if (!isLive) updateDemoRow(demoState().reports, selectedReport.id, change);
      loadState.reload();

      showToast(
        actionType === 'dismissed'
          ? isBn
            ? 'রিপোর্টটি সফলভাবে বাতিল করা হয়েছে।'
            : 'Report dismissed.'
          : isBn
            ? 'কন্টেন্ট মডারেট করা হয়েছে এবং অ্যাকশন রেকর্ড করা হয়েছে।'
            : 'Content moderated and action successfully recorded.',
        'success'
      );
      setSelectedReport(null);
    } catch {
      showToast(isBn ? 'কার্যক্রম সম্পন্ন হয়নি।' : 'Action failed.', 'error');
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <>
      <PageHeading
        title={isBn ? 'মডারেশন' : 'Moderation'}
        text={
          isBn
            ? 'ব্যবহারকারীরা যেসব লিস্টিং, রিভিউ ও অ্যাকাউন্ট রিপোর্ট করেছেন।'
            : 'Listings, reviews and accounts that people have reported.'
        }
      />
      <div className="space-y-3">
        <FilterTabs
          label={isBn ? 'অবস্থা' : 'Status'}
          value={statusTab}
          onChange={(value) => {
            setPage(0);
            setStatusTab(value);
          }}
          options={[
            { value: 'open', label: `${isBn ? 'অপেক্ষমাণ' : 'Open'} (${count(counts.open)})` },
            {
              value: 'actioned',
              label: `${isBn ? 'ব্যবস্থা নেওয়া' : 'Action taken'} (${count(counts.actioned)})`,
            },
            {
              value: 'dismissed',
              label: `${isBn ? 'বাতিল' : 'Dismissed'} (${count(counts.dismissed)})`,
            },
            { value: 'all', label: `${isBn ? 'সব' : 'All'} (${count(counts.total)})` },
          ]}
        />
        <label className="flex max-w-xs flex-col gap-1 text-sm font-medium text-content-secondary">
          {isBn ? 'কী নিয়ে রিপোর্ট' : 'What was reported'}
          <select
            value={targetFilter}
            onChange={(e) => {
              setPage(0);
              setTargetFilter(e.target.value as ReportTarget | 'all');
            }}
            className="min-h-[48px] rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
          >
            <option value="all">{isBn ? 'সবকিছু' : 'Everything'}</option>
            {(Object.keys(TARGET_NAMES) as ReportTarget[]).map((target) => (
              <option key={target} value={target}>
                {TARGET_NAMES[target][isBn ? 'bn' : 'en']}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Content Reports List */}
      <LoadGate state={loadState}>
        {reports.length === 0 ? (
          <EmptyState title={isBn ? 'এখানে কোনো রিপোর্ট নেই' : 'No reports here'} />
        ) : (
          <div className="space-y-4">
            {reports.map((report) => {
              const reasonMeta = REASON_LABELS[report.reason] || REASON_LABELS.other;

              return (
                <Card key={report.id} className="p-5 shadow-sm border border-stroke-subtle">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="space-y-2 flex-1">
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md bg-app-elevated px-2.5 py-1 text-sm font-semibold text-content-primary">
                          {TARGET_NAMES[report.target_type][isBn ? 'bn' : 'en']}
                        </span>
                        <Chip
                          label={isBn ? reasonMeta?.bn || '' : reasonMeta?.en || ''}
                          variant="status"
                          statusType={reasonMeta?.type || 'neutral'}
                        />
                      </div>

                      {/* Target Title & Summary */}
                      <h2 className="text-lg font-bold text-content-primary">
                        {report.target_title || report.target_id}
                      </h2>

                      {/* Report Details */}
                      <div className="rounded-md bg-app-elevated p-3 text-sm text-content-primary border border-stroke-subtle">
                        <span className="font-semibold text-content-primary">
                          {isBn ? 'অভিযোগকারীর বিবরণ:' : 'Report Details:'}{' '}
                        </span>
                        {report.details ||
                          (isBn ? 'কোনো অতিরিক্ত বিবরণ দেওয়া হয়নি।' : 'No details provided.')}
                      </div>

                      {/* Reporter Information & Timestamp */}
                      <div className="flex flex-wrap items-center gap-4 text-sm text-content-secondary pt-1">
                        <div>
                          {isBn ? 'রিপোর্ট করেছেন' : 'Reported by'}{' '}
                          <span className="font-medium text-content-primary">
                            {report.reporter_name ?? '—'}
                          </span>
                          {report.reporter_phone && ` · ${report.reporter_phone}`}
                        </div>
                        <div>{formatDateTime(report.created_at, locale)}</div>
                        {report.action_taken !== 'none' && (
                          <div className="text-accent font-medium">
                            {isBn ? 'গৃহীত ব্যবস্থা:' : 'Action taken:'}{' '}
                            {t(`dash-admin:actionTaken.${report.action_taken}`)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons for Open Reports */}
                    {report.status === 'open' ? (
                      <div className="flex flex-wrap gap-2 shrink-0 sm:flex-col pt-2 sm:pt-0">
                        <Button variant="danger" onClick={() => openActionModal(report, 'removed')}>
                          {isBn ? 'কন্টেন্ট সরান' : 'Remove'}
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => openActionModal(report, 'user_blocked')}
                        >
                          {isBn ? 'ব্যবহারকারী ব্লক' : 'Block user'}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => openActionModal(report, 'dismissed')}
                        >
                          {isBn ? 'বাতিল' : 'Dismiss'}
                        </Button>
                      </div>
                    ) : (
                      <div className="shrink-0 self-center">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${
                            report.status === 'actioned'
                              ? 'bg-app-tinted text-accent'
                              : 'bg-app-elevated text-content-primary'
                          }`}
                        >
                          {report.status === 'actioned'
                            ? isBn
                              ? 'পদক্ষেপ সম্পন্ন'
                              : 'Resolved'
                            : isBn
                              ? 'বাতিলকৃত'
                              : 'Dismissed'}
                        </span>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      {/* Moderation Confirmation Modal */}
      <Modal
        isOpen={Boolean(selectedReport)}
        onClose={() => !actionLoading && setSelectedReport(null)}
        title={
          actionType === 'dismissed'
            ? isBn
              ? 'রিপোর্ট বাতিল নিশ্চিতকরণ'
              : 'Confirm Report Dismissal'
            : actionType === 'user_blocked'
              ? isBn
                ? 'ব্যবহারকারী অ্যাকাউন্ট ব্লক'
                : 'Block Abusive User'
              : isBn
                ? 'কন্টেন্ট অপসারণ ও মডারেশন'
                : 'Remove Fake/Spam Content'
        }
      >
        {selectedReport && (
          <div className="space-y-4">
            <p className="text-sm text-content-secondary">
              {actionType === 'dismissed'
                ? isBn
                  ? 'এই রিপোর্টটি ভিত্তিহীন বিবেচনা করে বাতিল করা হবে। কন্টেন্ট অপরিবর্তিত থাকবে।'
                  : 'This report will be marked dismissed without affecting the target content.'
                : isBn
                  ? 'এই পদক্ষেপের ফলে সংশ্লিষ্ট কন্টেন্টটি প্ল্যাটফর্ম থেকে তাৎক্ষণিকভাবে প্রত্যাহার করা হবে।'
                  : 'This action will immediately remove/hide the reported content from Pranora.'}
            </p>

            <div>
              <label
                htmlFor="moderation-1"
                className="block text-sm font-semibold text-content-primary mb-1"
              >
                {isBn
                  ? 'প্রশাসক নোট / সিদ্ধান্তের কারণ (অডিট লগে সংরক্ষিত হবে):'
                  : 'Moderator Notes (Audit Log):'}
              </label>
              <textarea
                id="moderation-1"
                className="w-full rounded-md border border-stroke-medium bg-app-card p-3 text-base text-content-primary focus:border-stroke-active focus:outline-none"
                rows={3}
                value={moderatorNotes}
                onChange={(e) => setModeratorNotes(e.target.value)}
                placeholder={
                  isBn
                    ? 'সিদ্ধান্তের বিস্তারিত কারণ লিখুন...'
                    : 'Provide details for why this action is taken...'
                }
              />
            </div>

            {actionType !== 'dismissed' && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="blockUserCheck"
                  checked={blockUserChecked}
                  onChange={(e) => setBlockUserChecked(e.target.checked)}
                  className="h-6 w-6 shrink-0 cursor-pointer rounded border-stroke-medium text-accent focus:ring-stroke-focus"
                />
                <label
                  htmlFor="blockUserCheck"
                  className="text-sm text-content-primary select-none"
                >
                  {isBn
                    ? 'সংশ্লিষ্ট অ্যাকাউন্ট ব্লক করুন (নতুন কোনো লিস্টিং বা রিপোর্ট পোস্ট বন্ধ হবে)'
                    : 'Block associated user account from creating further content'}
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4 border-t border-stroke-subtle">
              <Button
                variant="ghost"
                disabled={actionLoading}
                onClick={() => setSelectedReport(null)}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant={actionType === 'dismissed' ? 'secondary' : 'danger'}
                isLoading={actionLoading}
                onClick={handleExecuteModeration}
              >
                {actionType === 'dismissed'
                  ? isBn
                    ? 'রিপোর্ট বাতিল করুন'
                    : 'Dismiss Report'
                  : isBn
                    ? 'পদক্ষেপ প্রয়োগ করুন'
                    : 'Confirm Moderation'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
