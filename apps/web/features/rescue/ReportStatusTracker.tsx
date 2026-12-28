'use client';

import React, { useState } from 'react';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Check, Clock, Input, Lock, MapPin } from '@pranora/ui';
import type { MyReportStatusResponse } from '@pranora/api';
import type { RescueStatus } from '@pranora/types';
import { EmptyState, IconTile } from '../../components/dashboard';
import { KIND_ICONS } from './kindIcons';

interface ReportStatusTrackerProps {
  initialReport?: MyReportStatusResponse | null;
  onSearch?: (reportId: string) => Promise<MyReportStatusResponse | null>;
  onNewReport?: () => void;
}

interface StepDefinition {
  key: string;
  bnTitle: string;
  enTitle: string;
  bnDesc: string;
  enDesc: string;
}

const STEPS: StepDefinition[] = [
  {
    key: 'submitted',
    bnTitle: 'জমা',
    enTitle: 'Submitted',
    bnDesc: 'রিপোর্টটি সফলভাবে ডাটাবেজে সংরক্ষিত হয়েছে।',
    enDesc: 'Report safely registered in the system.',
  },
  {
    key: 'under_review',
    bnTitle: 'দেখা হচ্ছে',
    enTitle: 'Under Review',
    bnDesc: 'সমন্বয়কারী ও শেল্টার দল জরুরি অবস্থা ও বিবরণ যাচাই করছেন।',
    enDesc: 'Reviewers are evaluating priority and dispatching help.',
  },
  {
    key: 'rescue_in_progress',
    bnTitle: 'উদ্ধার চলছে',
    enTitle: 'Rescue in Progress',
    bnDesc: 'উদ্ধারকারী দল মাঠে নিয়োজিত এবং উদ্ধার কাজ পরিচালিত হচ্ছে।',
    enDesc: 'Rescuer is actively en route and carrying out rescue.',
  },
  {
    key: 'closed',
    bnTitle: 'শেষ',
    enTitle: 'Closed',
    bnDesc: 'প্রাণীটির প্রাথমিক চিকিৎসা, আশ্রয় বা মালিকের কাছে হস্তান্তর সম্পন্ন।',
    enDesc: 'Medical care, shelter transfer, or reunification complete.',
  },
];

function getActiveStepIndex(status: RescueStatus): number {
  switch (status) {
    case 'submitted':
      return 0;
    case 'under_review':
      return 1;
    case 'assigned':
    case 'rescue_in_progress':
      return 2;
    case 'closed':
      return 3;
    case 'rejected':
    case 'duplicate':
      return -1; // Special terminal state
    default:
      return 0;
  }
}

const URGENCY_LABELS: Record<string, { bn: string; en: string; style: string }> = {
  critical: { bn: 'খুব জরুরি', en: 'Critical', style: 'bg-emergency-600 text-white' },
  high: { bn: 'উচ্চ', en: 'High', style: 'bg-warning-solid text-white' },
  medium: { bn: 'মাঝারি', en: 'Medium', style: 'bg-green-700 text-white' },
  low: { bn: 'কম', en: 'Low', style: 'bg-app-elevated text-content-primary' },
};

export function ReportStatusTracker({
  initialReport = null,
  onSearch,
  onNewReport,
}: ReportStatusTrackerProps) {
  const { t, isBangla, locale } = useLocale();
  const [reportIdInput, setReportIdInput] = useState('');
  const [report, setReport] = useState<MyReportStatusResponse | null>(initialReport);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const search = async (query: string) => {
    if (!query) return;

    setIsSearching(true);
    setSearchError(null);

    try {
      if (onSearch) {
        const found = await onSearch(query);
        if (found) {
          setReport(found);
        } else {
          setReport(null);
          setSearchError(
            isBangla
              ? 'এই আইডির কোনো রিপোর্ট পাওয়া যায়নি। অনুগ্রহ করে আইডি যাচাই করুন।'
              : 'No report found with this tracking ID. Please verify and try again.'
          );
        }
      }
    } catch (err: unknown) {
      console.error('Report search failed', err);
      // Already in the reader's language, for example that signing in is needed
      setSearchError((err instanceof Error && err.message) || t('common:load.failed'));
    } finally {
      setIsSearching(false);
    }
  };

  const activeIndex = report ? getActiveStepIndex(report.status) : 0;
  const isTerminalOther = report && (report.status === 'rejected' || report.status === 'duplicate');

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <Card>
        <label
          htmlFor="report-tracking-id"
          className="block text-sm font-semibold mb-2 text-content-primary">
          {isBangla ? 'রিপোর্ট ট্র্যাকিং আইডি লিখুন' : 'Enter Report Tracking ID'}
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void search(reportIdInput.trim());
          }}
          className="flex gap-2"
        >
          <Input
            id="report-tracking-id"
            placeholder={isBangla ? 'রিপোর্ট জমার পর পাওয়া আইডি' : 'The ID you got after reporting'}
            value={reportIdInput}
            onChange={(e) => setReportIdInput(e.target.value)}
            className="flex-1"
          />
          <Button type="submit" variant="primary" disabled={isSearching || !reportIdInput.trim()}>
            {isSearching ? (isBangla ? 'খোঁজা হচ্ছে...' : 'Searching...') : isBangla ? 'খুঁজুন' : 'Track'}
          </Button>
        </form>

        {searchError && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {searchError}
          </p>
        )}
      </Card>

      {/* Report Status Content */}
      {report ? (
        <Card className="space-y-6">
          {/* Header Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stroke-subtle">
            <div>
              <div className="flex items-center gap-2">
                <IconTile Icon={KIND_ICONS[report.kind]} />
                <div>
                  <h2 className="text-lg font-bold text-content-primary">
                    {isBangla ? report.statusBn : report.statusEn}
                  </h2>
                  <p className="text-sm font-mono text-content-secondary">
                    ID: {report.reportId}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`text-sm px-2.5 py-1 rounded-full font-semibold ${
                  URGENCY_LABELS[report.urgency]?.style ?? 'bg-app-elevated'
                }`}
              >
                {isBangla
                  ? URGENCY_LABELS[report.urgency]?.bn
                  : URGENCY_LABELS[report.urgency]?.en}
              </span>
              <span className="text-sm px-2.5 py-1 rounded-full bg-app-tinted text-accent border border-stroke-medium font-medium">
                {t(`pets:species.${report.species}`)}
              </span>
            </div>
          </div>

          {/* Details Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-content-secondary">
            {report.areaText && (
              <div>
                <span className="inline-flex items-center gap-1 font-semibold text-content-primary">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {isBangla ? 'এলাকা:' : 'Area:'}
                </span>{' '}
                {report.areaText}
              </div>
            )}
            <div>
              <span className="inline-flex items-center gap-1 font-semibold text-content-primary">
                <Clock className="h-4 w-4" aria-hidden="true" />
                {isBangla ? 'দাখিলের সময়: ' : 'Reported At:'}
              </span>{' '}
              {formatDateTime(report.createdAt, locale)}
            </div>
          </div>

          {/* 4-Step Vertical / Horizontal Stepper */}
          {isTerminalOther ? (
            <div className="p-4 rounded-xl bg-app-elevated border border-stroke-medium text-center">
              <p className="text-sm font-bold text-content-primary">
                {report.status === 'rejected'
                  ? isBangla
                    ? 'রিপোর্টটি বাতিল করা হয়েছে।'
                    : 'Report was rejected or cancelled.'
                  : isBangla
                  ? 'এই রিপোর্টটি কাছাকাছি বিদ্যমান অপর একটি রিপোর্টের সাথে মার্জ করা হয়েছে।'
                  : 'Report was merged with an existing duplicate report.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              <h3 className="text-sm font-semibold text-content-primary">
                {isBangla ? 'উদ্ধার অগ্রগতি' : 'Rescue Progress'}
              </h3>
              <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-stroke-subtle">
                {STEPS.map((step, idx) => {
                  const isCompleted = activeIndex > idx || activeIndex === 3;
                  const isCurrent = activeIndex === idx && activeIndex !== 3;

                  return (
                    <div key={step.key} className="relative flex items-start gap-3">
                      {/* Step Circle */}
                      <div
                        className={`absolute -left-6 sm:-left-8 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                          isCompleted
                            ? 'bg-green-600 text-white ring-4 ring-stroke-focus'
                            : isCurrent
                            ? 'bg-green-600 text-white ring-4 ring-primary/20 animate-pulse'
                            : 'bg-app-elevated text-content-secondary'
                        }`}
                      >
                        {isCompleted ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          formatNumber(idx + 1, locale)
                        )}
                      </div>

                      {/* Step Details */}
                      <div className="pl-2">
                        <h4
                          className={`text-sm font-semibold ${
                            isCompleted || isCurrent
                              ? 'text-content-primary'
                              : 'text-content-secondary'
                          }`}
                        >
                          {isBangla ? step.bnTitle : step.enTitle}
                        </h4>
                        <p className="text-sm text-content-secondary mt-0.5">
                          {isBangla ? step.bnDesc : step.enDesc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Privacy Budget Disclaimer */}
          <div className="p-3.5 rounded-xl bg-app-elevated border border-stroke-subtle flex items-start gap-2.5">
            <Lock className="h-5 w-5 shrink-0 text-content-secondary" aria-hidden="true" />
            <p className="text-sm text-content-secondary leading-relaxed">
              {isBangla
                ? 'নিরাপত্তা ও গোপনীয়তা বিধিমালার কারণে উদ্ধারকারীর ব্যক্তিগত যোগাযোগ বা অভ্যন্তরীণ নোট রিপোর্টারের কাছে প্রদর্শন করা হয় না।'
                : 'To protect responder safety and privacy, direct rescuer contact details and internal operational logs are kept confidential.'}
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {onNewReport && (
              <Button variant="secondary" onClick={onNewReport}>
                {isBangla ? 'নতুন রিপোর্ট করুন' : 'Submit Another Report'}
              </Button>
            )}
            <Button variant="primary" onClick={() => search(report.reportId)} disabled={isSearching}>
              {isBangla ? 'রিফ্রেশ করুন' : 'Refresh Status'}
            </Button>
          </div>
        </Card>
      ) : (
        /* Empty Prompt */
        <EmptyState
          title={isBangla ? 'রিপোর্টের অগ্রগতি দেখুন' : 'Track your rescue report'}
          text={
            isBangla
              ? 'রিপোর্ট করার পর পাওয়া ট্র্যাকিং আইডি উপরের ঘরে লিখে "খুঁজুন" চাপুন।'
              : 'Enter the tracking ID you got after reporting, then press Track.'
          }
          action={
            onNewReport && (
              <Button variant="secondary" size="sm" onClick={onNewReport}>
                {isBangla ? 'নতুন প্রাণী রিপোর্ট করতে চান?' : 'Need to report an animal?'}
              </Button>
            )
          }
        />
      )}
    </div>
  );
}
