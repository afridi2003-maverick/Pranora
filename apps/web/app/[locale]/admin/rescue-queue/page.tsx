'use client';

/**
 * apps/web/app/[locale]/admin/rescue-queue/page.tsx
 * Task: ADM-3 — Admin Urgent Rescue Report Queue
 * Owner: Afridi | Sprint: S4
 */

import React, { useState } from 'react';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Modal } from '@pranora/ui';
import {
  listUrgentRescueReports,
  reviewRescueReport,
  type UrgentRescueReportItem,
} from '@pranora/api';
import type { UrgencyLevel, AnimalReportKind } from '@pranora/types';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { EmptyState, FilterTabs, PageHeading } from '../../../../components/dashboard';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';
import { demoState, updateDemoRow } from '../../../../lib/demoAdmin';

const KIND_LABEL: Record<AnimalReportKind, { bn: string; en: string }> = {
  injured: { bn: 'আহত প্রাণী', en: 'Injured Animal' },
  lost: { bn: 'হারিয়ে যাওয়া', en: 'Lost Pet' },
  found: { bn: 'খুঁজে পাওয়া', en: 'Found Pet' },
  abandoned: { bn: 'পরিত্যক্ত প্রাণী', en: 'Abandoned' },
};

const URGENCY_CONFIG: Record<
  UrgencyLevel,
  { bn: string; en: string; type: 'emergency' | 'pending' | 'confirmed' | 'neutral' }
> = {
  critical: { bn: 'জীবনঝুঁকি', en: 'Critical', type: 'emergency' },
  high: { bn: 'উচ্চ জরুরি', en: 'High', type: 'pending' },
  medium: { bn: 'সাধারণ জরুরি', en: 'Medium', type: 'confirmed' },
  low: { bn: 'স্বাভাবিক', en: 'Low', type: 'neutral' },
};

export default function AdminRescueQueuePage() {
  const { t, locale } = useLocale();
  const isBn = locale === 'bn';
  const { supabase, isLive } = useSession();

  const [reports, setReports, loadState] = useLiveData<UrgentRescueReportItem[]>(
    (client) => listUrgentRescueReports(client),
    { empty: [], sample: () => [...demoState().rescue] }
  );
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyLevel | 'all'>('all');
  const [modalItem, setModalItem] = useState<{
    report: UrgentRescueReportItem;
    accept: boolean;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const { showToast: addToast } = useToast();
  const showToast = (message: string, kind: 'success' | 'error') =>
    addToast({ type: kind === 'error' ? 'warning' : kind, message });

  const filteredReports = reports.filter((r) => {
    if (urgencyFilter !== 'all' && r.urgency !== urgencyFilter) return false;
    return true;
  });

  async function handleConfirmReview() {
    if (!modalItem) return;
    setActionLoading(true);
    try {
      if (isLive) {
        await reviewRescueReport(supabase, {
          reportId: modalItem.report.id,
          accept: modalItem.accept,
        });
      } else {
        updateDemoRow(demoState().rescue, modalItem.report.id, null);
      }
      setReports((prev) => prev.filter((r) => r.id !== modalItem.report.id));

      showToast(
        modalItem.accept
          ? isBn
            ? 'রিপোর্টটি অনুমোদিত হয়েছে এবং কেস ওপেন হয়েছে! 🚑'
            : 'Report approved and rescue case opened.'
          : isBn
            ? 'রিপোর্টটি বাতিল করা হয়েছে।'
            : 'Report has been dismissed.',
        'success'
      );
      setModalItem(null);
    } catch {
      showToast(isBn ? 'কার্যক্রম সম্পন্ন হয়নি।' : 'Action failed.', 'error');
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <>
      <PageHeading
        title={isBn ? 'জরুরি উদ্ধার' : 'Rescue queue'}
        text={
          isBn
            ? 'নতুন জরুরি রিপোর্ট। সবচেয়ে জরুরিটি আগে দেখুন।'
            : 'New urgent reports. Look at the most critical one first.'
        }
      />
      <FilterTabs
        label={isBn ? 'জরুরিতা' : 'Urgency'}
        value={urgencyFilter}
        onChange={setUrgencyFilter}
        options={(['all', 'critical', 'high', 'medium', 'low'] as const).map((level) => ({
          value: level,
          label:
            level === 'all' ? (isBn ? 'সব' : 'All') : URGENCY_CONFIG[level][isBn ? 'bn' : 'en'],
        }))}
      />

      <div className="space-y-4">
        <LoadGate state={loadState}>
          {filteredReports.length === 0 ? (
            <EmptyState
              title={isBn ? 'কোনো অপেক্ষমাণ জরুরি রিপোর্ট নেই' : 'No urgent reports are waiting'}
            />
          ) : (
            filteredReports.map((report) => {
              const urgency = URGENCY_CONFIG[report.urgency];
              const kind = KIND_LABEL[report.kind] ?? { bn: report.kind, en: report.kind };
              const species = t(`pets:species.${report.species}`);

              return (
                <Card
                  key={report.id}
                  className={`p-5 border-l-4 ${
                    report.urgency === 'critical'
                      ? 'border-l-emergency-600'
                      : report.urgency === 'high'
                        ? 'border-l-warning-line'
                        : 'border-l-stroke-active'
                  }`}
                >
                  <div className="flex flex-col md:flex-row gap-4 items-start">
                    {report.photos.length > 0 && (
                      <img
                        src={report.photos[0]}
                        alt={species}
                        className="h-36 w-full shrink-0 rounded-xl object-cover md:w-36"
                      />
                    )}

                    {/* Details */}
                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Chip
                          label={isBn ? urgency.bn : urgency.en}
                          variant="status"
                          statusType={urgency.type}
                        />
                        <span className="font-semibold text-sm px-2 py-0.5 rounded bg-app-elevated text-content-primary">
                          {isBn ? kind.bn : kind.en} · {species}
                        </span>
                        <span className="text-sm text-content-secondary">
                          {formatDateTime(report.created_at, locale)}
                        </span>
                      </div>

                      <p className="text-base font-medium text-content-primary">
                        {report.description ??
                          (isBn ? 'কোনো বিবরণ দেওয়া হয়নি' : 'No description provided')}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm text-content-secondary pt-1">
                        <div>
                          <span className="font-semibold">{isBn ? 'স্থান:' : 'Area:'}</span>{' '}
                          {report.area_text ?? '—'}
                        </div>
                        <div>
                          <span className="font-semibold">{isBn ? 'রিপোর্টার:' : 'Reporter:'}</span>{' '}
                          {report.reporter_name ?? '—'}
                        </div>
                        {report.contact_phone && (
                          <div>
                            <span className="font-semibold">{isBn ? 'ফোন:' : 'Phone:'}</span>{' '}
                            {report.contact_phone}
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex gap-2 pt-2 flex-wrap">
                        <Button
                          variant="primary"
                          onClick={() => setModalItem({ report, accept: true })}
                        >
                          {isBn ? 'অনুমোদন ও কেস শুরু' : 'Approve & Open Case'}
                        </Button>
                        <Button
                          variant="danger"
                          onClick={() => setModalItem({ report, accept: false })}
                        >
                          {isBn ? 'বাতিল করুন' : 'Dismiss Report'}
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </LoadGate>
      </div>

      {/* Confirmation Modal */}
      {modalItem && (
        <Modal
          isOpen={true}
          onClose={() => setModalItem(null)}
          title={
            modalItem.accept
              ? isBn
                ? 'উদ্ধার কেস অনুমোদন করবেন?'
                : 'Approve Rescue Case?'
              : isBn
                ? 'রিপোর্টটি বাতিল করবেন?'
                : 'Dismiss Report?'
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-content-secondary">
              {modalItem.accept
                ? isBn
                  ? 'এই রিপোর্টটি অনুমোদন করলে স্বয়ংক্রিয়ভাবে একটি রেসকিউ কেস তৈরি হবে এবং উদ্ধারকারীদের নিকট নোটিফিকেশন পাঠানো যাবে।'
                  : 'Approving this report will create an active rescue case and alert nearby responders.'
                : isBn
                  ? 'আপনি কি নিশ্চিত যে এই রিপোর্টটি বাতিল করতে চান?'
                  : 'Are you sure you want to dismiss this report?'}
            </p>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="ghost" onClick={() => setModalItem(null)} disabled={actionLoading}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant={modalItem.accept ? 'primary' : 'danger'}
                onClick={handleConfirmReview}
                isLoading={actionLoading}
              >
                {isBn ? 'নিশ্চিত করুন' : 'Confirm'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
