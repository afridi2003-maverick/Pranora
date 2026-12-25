'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import type { RescueAssignmentWithReport } from '@pranora/api';
import { Bell, Footprints, ClipboardList, PawPrint } from '@pranora/ui';
import { RescuerAssignmentCard } from './RescuerAssignmentCard';

interface RescuerCasesListProps {
  initialAssignments: RescueAssignmentWithReport[];
  onRespond?: (assignmentId: string, accept: boolean, declineReason?: string) => Promise<void>;
  onViewCase?: (caseId: string) => void;
}

export function RescuerCasesList({
  initialAssignments,
  onRespond,
  onViewCase,
}: RescuerCasesListProps) {
  const { t, isBangla } = useLocale();
  const [items, setItems] = useState<RescueAssignmentWithReport[]>(initialAssignments);
  const [activeTab, setActiveTab] = useState<'offered' | 'accepted' | 'all'>('offered');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasError, setHasError] = useState(false);

  const offeredCount = items.filter((i) => i.assignment.status === 'offered').length;
  const acceptedCount = items.filter((i) => i.assignment.status === 'accepted').length;

  const handleRespond = async (assignmentId: string, accept: boolean, declineReason?: string) => {
    setIsSubmitting(true);
    setHasError(false);
    try {
      if (onRespond) {
        await onRespond(assignmentId, accept, declineReason);
      }

      // Optimistic local state update
      setItems((prev) =>
        prev.map((i) => {
          if (i.assignment.id === assignmentId) {
            return {
              ...i,
              assignment: {
                ...i.assignment,
                status: accept ? 'accepted' : 'declined',
                decline_reason: declineReason || null,
                responded_at: new Date().toISOString(),
              },
              rescueCase: {
                ...i.rescueCase,
                status: accept ? 'rescue_in_progress' : 'under_review',
              },
            };
          }
          return i;
        })
      );
    } catch {
      setHasError(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredItems = items.filter((i) => {
    if (activeTab === 'offered') return i.assignment.status === 'offered';
    if (activeTab === 'accepted') return i.assignment.status === 'accepted';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex border-b border-stroke-subtle gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('offered')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'offered'
              ? 'border-primary text-primary font-bold'
              : 'border-transparent text-content-secondary hover:text-content-primary'
          }`}
        >
          <span><Bell className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'নতুন প্রস্তাবনা' : 'Offered Cases'}</span>
          {offeredCount > 0 && (
            <span className="px-2 py-0.5 text-xs rounded-full bg-warning-solid text-white font-bold">
              {formatNumber(offeredCount, isBangla ? 'bn' : 'en')}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('accepted')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'accepted'
              ? 'border-primary text-primary font-bold'
              : 'border-transparent text-content-secondary hover:text-content-primary'
          }`}
        >
          <span><Footprints className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'চলমান কেসসমূহ' : 'In Progress'}</span>
          {acceptedCount > 0 && (
            <span className="px-2 py-0.5 text-xs rounded-full bg-green-600 text-white font-bold">
              {formatNumber(acceptedCount, isBangla ? 'bn' : 'en')}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all ${
            activeTab === 'all'
              ? 'border-primary text-primary font-bold'
              : 'border-transparent text-content-secondary hover:text-content-primary'
          }`}
        >
          <ClipboardList className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'সকল রেকর্ড' : 'All History'}
        </button>
      </div>

      {hasError && (
        <p role="alert" className="p-3 rounded-lg border border-danger-line bg-danger-soft text-danger text-sm">
          {t('common:load.actionFailed')}
        </p>
      )}

      {/* List of Case Cards */}
      {filteredItems.length > 0 ? (
        <div className="space-y-4">
          {filteredItems.map((item) => (
            <RescuerAssignmentCard
              key={item.assignment.id}
              item={item}
              onRespond={handleRespond}
              onViewCase={onViewCase}
              isSubmitting={isSubmitting}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 px-4 rounded-2xl border border-dashed border-stroke-subtle bg-app-card">
          <span className="text-4xl block mb-2"><PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <h3 className="text-base font-semibold text-content-primary mb-1">
            {activeTab === 'offered'
              ? isBangla
                ? 'এই মুহূর্তে কোনো নতুন কেসের প্রস্তাব নেই'
                : 'No pending case offers right now'
              : isBangla
              ? 'কোনো কেস পাওয়া যায়নি'
              : 'No rescue cases in this category'}
          </h3>
          <p className="text-xs text-content-secondary max-w-sm mx-auto">
            {isBangla
              ? 'নতুন কেস এলে নোটিফিকেশনের মাধ্যমে আপনাকে জানানো হবে।'
              : 'You will receive immediate notifications when new emergency cases are dispatched in your area.'}
          </p>
        </div>
      )}
    </div>
  );
}
