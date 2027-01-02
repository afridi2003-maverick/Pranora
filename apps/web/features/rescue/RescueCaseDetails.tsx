'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { ArrowUpRight, Button, Card, Chip } from '@pranora/ui';
import type { RescueStatus, RescueOutcome } from '@pranora/types';
import { formatDateTime } from '../../lib/booking';
import { CASE_STATUS_KEY } from './caseStatus';
import type { RescueCaseFullDetails } from './caseDetailMockData';
import { CaseUpdateTimeline } from './CaseUpdateTimeline';
import { AddCaseUpdateForm } from './AddCaseUpdateForm';
import { CloseCaseOutcomeModal } from './CloseCaseOutcomeModal';
import { UrgentReportAlertBanner } from './UrgentReportAlertBanner';
import { DuplicateReportsCard } from './DuplicateReportsCard';
import type { PotentialDuplicateReport } from '@pranora/api';

interface RescueCaseDetailsProps {
  initialDetails: RescueCaseFullDetails;
  initialDuplicates?: PotentialDuplicateReport[];
  onAddUpdate?: (payload: {
    case_id: string;
    note?: string | null;
    status?: RescueStatus | null;
    photos?: string[];
  }) => Promise<{ error?: string }>;
  onCloseCase?: (payload: {
    case_id: string;
    outcome: RescueOutcome;
    note?: string | null;
    pet_id?: string | null;
  }) => Promise<{ error?: string }>;
  onCloseCaseClick?: () => void;
  onMergeDuplicate?: (
    duplicateId: string,
    targetId: string
  ) => Promise<{ success: boolean; error?: string }>;
}

export function RescueCaseDetails({
  initialDetails,
  initialDuplicates,
  onAddUpdate,
  onCloseCase,
  onCloseCaseClick,
  onMergeDuplicate,
}: RescueCaseDetailsProps) {
  const { t, locale, isBangla } = useLocale();
  const [details, setDetails] = useState<RescueCaseFullDetails>(initialDetails);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);

  const { rescueCase, report, updates } = details;

  const handleMergeDuplicate = async (duplicateId: string, targetId: string) => {
    if (onMergeDuplicate) {
      const res = await onMergeDuplicate(duplicateId, targetId);
      if (!res.success) return res;
    }
    const mergeUpdate = {
      id: `upd-merge-${Date.now().toString(36)}`,
      case_id: rescueCase.id,
      author_id: 'rescuer-current',
      author_name: isBangla ? 'বর্তমান উদ্ধারকারী' : 'Current Rescuer',
      author_role: 'rescuer',
      status: null,
      note: isBangla
        ? `নকল রিপোর্ট #${duplicateId.slice(0, 8)} সফলভাবে এই কেসে একীভূত করা হয়েছে।`
        : `Duplicate report #${duplicateId.slice(0, 8)} was merged into this case.`,
      photos: [],
      created_at: new Date().toISOString(),
    };
    setDetails((prev) => ({
      ...prev,
      updates: [...prev.updates, mergeUpdate],
    }));
    return { success: true };
  };

  const handlePostUpdate = async (payload: {
    case_id: string;
    note?: string | null;
    status?: RescueStatus | null;
    photos?: string[];
  }): Promise<{ error?: string }> => {
    setIsSubmitting(true);
    try {
      if (onAddUpdate) {
        const res = await onAddUpdate(payload);
        if (res.error) return res;
      }

      const newUpdate = {
        id: `upd-${Date.now().toString(36)}`,
        case_id: payload.case_id,
        author_id: 'rescuer-current',
        author_name: isBangla ? 'বর্তমান উদ্ধারকারী' : 'Current Rescuer',
        author_role: 'rescuer',
        status: payload.status ?? null,
        note: payload.note ?? null,
        photos: payload.photos ?? [],
        created_at: new Date().toISOString(),
      };

      setDetails((prev) => ({
        ...prev,
        rescueCase: {
          ...prev.rescueCase,
          status: payload.status || prev.rescueCase.status,
        },
        updates: [...prev.updates, newUpdate],
      }));

      return {};
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteClose = async (payload: {
    case_id: string;
    outcome: RescueOutcome;
    note?: string | null;
    pet_id?: string | null;
  }): Promise<{ error?: string; success?: boolean }> => {
    setIsSubmitting(true);
    try {
      if (onCloseCase) {
        const res = await onCloseCase(payload);
        if (res.error) return res;
      }

      const closedTimestamp = new Date().toISOString();
      const closeAuditUpdate = {
        id: `upd-close-${Date.now().toString(36)}`,
        case_id: payload.case_id,
        author_id: 'rescuer-current',
        author_name: isBangla ? 'উদ্ধারকারী দল' : 'Rescue Team',
        author_role: 'rescuer',
        status: 'closed' as RescueStatus,
        note: payload.note ?? null,
        photos: [],
        created_at: closedTimestamp,
      };

      setDetails((prev) => ({
        ...prev,
        rescueCase: {
          ...prev.rescueCase,
          status: 'closed',
          outcome: payload.outcome,
          outcome_note: payload.note || null,
          closed_at: closedTimestamp,
          pet_id: payload.pet_id || prev.rescueCase.pet_id,
        },
        updates: [...prev.updates, closeAuditUpdate],
      }));

      return { success: true };
    } finally {
      setIsSubmitting(false);
    }
  };

  const isClosed = rescueCase.status === 'closed';

  return (
    <div className="space-y-6">
      {/* Urgent Report Alert & 15-min Escalation Window (RSC-6) */}
      {!isClosed && <UrgentReportAlertBanner report={report} />}

      {/* Potential Duplicate Reports Detection & Merge (RSC-8) */}
      <DuplicateReportsCard
        currentReport={report}
        duplicates={initialDuplicates}
        onMergeDuplicate={handleMergeDuplicate}
      />

      {/* 1. Header Card */}
      <Card className="p-4 sm:p-6 border-stroke-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stroke-subtle">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-xl font-bold text-content-primary">
                {t(`pets:species.${report.species}`)} · {t(`rescue:report.types.${report.kind}`)}
              </h2>
              <p className="text-sm text-content-secondary mt-0.5 break-all">
                {isBangla ? 'কেস নম্বর' : 'Case number'}: {rescueCase.id}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Chip
              variant="status"
              statusType={isClosed ? 'completed' : 'confirmed'}
              label={t(`rescue:caseStatus.${CASE_STATUS_KEY[rescueCase.status]}`)}
            />
            <Chip
              variant="status"
              statusType={
                report.urgency === 'critical'
                  ? 'emergency'
                  : report.urgency === 'high'
                    ? 'pending'
                    : 'neutral'
              }
              label={t(`dash-work:rescuer.urgency.${report.urgency}`)}
            />

            {!isClosed && (
              <Button
                variant="secondary"
                onClick={() => {
                  if (onCloseCaseClick) onCloseCaseClick();
                  else setIsCloseModalOpen(true);
                }}
              >
                {isBangla ? 'কেস সম্পন্ন করুন' : 'Close Case'}
              </Button>
            )}
          </div>
        </div>

        {/* Closed Outcome Showcase Banner */}
        {isClosed && rescueCase.outcome && (
          <div className="p-4 rounded-xl bg-app-tinted border border-stroke-medium space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div>
                  <h3 className="text-base font-bold text-accent">
                    {isBangla
                      ? 'কেস সম্পন্ন ও ফলাফল রেকর্ডকৃত'
                      : 'Case Closed with Recorded Outcome'}
                  </h3>
                  <span className="text-sm font-bold px-2.5 py-0.5 rounded-full bg-app-tinted text-accent">
                    {t(`dash-work:rescuer.outcome.${rescueCase.outcome}`)}
                  </span>
                </div>
              </div>
              {rescueCase.closed_at && (
                <span className="text-sm text-accent">
                  {formatDateTime(rescueCase.closed_at, isBangla)}
                </span>
              )}
            </div>

            {rescueCase.outcome_note && (
              <p className="text-sm text-accent italic pt-1">
                &ldquo;{rescueCase.outcome_note}&rdquo;
              </p>
            )}
          </div>
        )}

        {/* 2. Overview Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Photos */}
          <div className="md:col-span-1 space-y-2">
            <h3 className="text-sm font-semibold text-content-secondary">
              {isBangla ? 'রিপোর্টকৃত ছবি' : 'Report Photos'}
            </h3>
            {report.photos && report.photos.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {report.photos.map((src, i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-xl overflow-hidden border border-stroke-subtle"
                  >
                    <img
                      src={src}
                      alt={t('dash-work:common.photoAlt', {
                        number: formatNumber(i + 1, locale),
                      })}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="aspect-video rounded-xl bg-app-elevated flex items-center justify-center text-sm text-content-secondary">
                {isBangla ? 'ছবি নেই' : 'No photos'}
              </div>
            )}
          </div>

          {/* Details & Location */}
          <div className="md:col-span-2 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-content-secondary mb-1">
                {isBangla ? 'ঘটনাস্থল ও এলাকা' : 'Incident Location'}
              </h3>
              <p className="text-base font-semibold text-content-primary">
                {report.area_text || (isBangla ? 'এলাকা নির্ধারিত নয়' : 'Location unspecified')}
              </p>
              {report.lat != null && report.lng != null && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${report.lat},${report.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center gap-1 font-semibold text-accent hover:underline"
                >
                  {t('rescue:case.map')}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>

            {report.description && (
              <div>
                <h3 className="text-sm font-semibold text-content-secondary mb-1">
                  {isBangla ? 'প্রাথমিক বিবরণ' : 'Initial Description'}
                </h3>
                <p className="text-base text-content-primary leading-relaxed bg-app-elevated p-3 rounded-xl border border-stroke-subtle">
                  {report.description}
                </p>
              </div>
            )}

            {/* Confidential Hotline for Rescuer / Admin */}
            {report.contact_phone && (
              <div className="p-3 rounded-xl bg-app-tinted border border-stroke-medium flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-accent block">
                    {isBangla
                      ? 'রিপোর্টার হটলাইন (গোপনীয়)'
                      : 'Reporter Direct Contact (Confidential)'}
                  </span>
                  <span className="font-mono text-sm font-bold text-accent">
                    {report.contact_phone}
                  </span>
                </div>
                <a
                  href={`tel:${report.contact_phone}`}
                  className="inline-flex min-h-[48px] shrink-0 items-center px-5 rounded-pill bg-green-700 text-white font-semibold text-base hover:bg-green-800"
                >
                  {isBangla ? 'কল করুন' : 'Call Reporter'}
                </a>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* 3. Add Update Form (If case is open) */}
      {!isClosed && (
        <AddCaseUpdateForm
          caseId={rescueCase.id}
          currentStatus={rescueCase.status}
          onSubmit={handlePostUpdate}
          isSubmitting={isSubmitting}
        />
      )}

      {/* 4. Timeline */}
      <CaseUpdateTimeline rescueCase={rescueCase} updates={updates} />

      {/* 5. Close Case Outcome Modal */}
      <CloseCaseOutcomeModal
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        caseId={rescueCase.id}
        animalSpecies={report.species}
        isLostReport={report.kind === 'lost' || report.kind === 'found'}
        onSubmit={handleExecuteClose}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}
