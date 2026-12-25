'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Card, Button, Modal } from '@pranora/ui';
import type { AnimalReportRow, PotentialDuplicateReport } from '@pranora/api';
import { formatDateTime } from '../../lib/booking';

interface DuplicateReportsCardProps {
  currentReport: AnimalReportRow;
  duplicates?: PotentialDuplicateReport[];
  onMergeDuplicate?: (duplicateId: string, targetId: string) => Promise<{ success: boolean; error?: string }>;
}

export function DuplicateReportsCard({
  currentReport,
  duplicates = [],
  onMergeDuplicate,
}: DuplicateReportsCardProps) {
  const { t, isBangla } = useLocale();

  const [candidates, setCandidates] = useState<PotentialDuplicateReport[]>(duplicates);
  const [selectedCandidate, setSelectedCandidate] = useState<PotentialDuplicateReport | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [mergeSuccessMsg, setMergeSuccessMsg] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (candidates.length === 0 && !mergeSuccessMsg) {
    return null;
  }

  const handleOpenCompare = (candidate: PotentialDuplicateReport) => {
    setSelectedCandidate(candidate);
    setIsComparing(true);
    setErrorMessage(null);
  };

  const handleExecuteMerge = async () => {
    if (!selectedCandidate) return;

    setIsMerging(true);
    setErrorMessage(null);

    try {
      if (onMergeDuplicate) {
        const res = await onMergeDuplicate(selectedCandidate.id, currentReport.id);
        if (!res.success) {
          setErrorMessage(res.error || (isBangla ? 'রিপোর্ট একীভূত করা সম্ভব হয়নি।' : 'Failed to merge report.'));
          setIsMerging(false);
          return;
        }
      }

      // Optimistically remove from candidates list
      setCandidates((prev) => prev.filter((c) => c.id !== selectedCandidate.id));
      setIsComparing(false);
      setMergeSuccessMsg(
        isBangla
          ? `রিপোর্ট #${selectedCandidate.id.slice(0, 8)} সফলভাবে বর্তমান কেসে একীভূত করা হয়েছে।`
          : `Report #${selectedCandidate.id.slice(0, 8)} successfully merged into this case.`
      );
      setSelectedCandidate(null);
    } catch {
      setErrorMessage(isBangla ? 'সার্ভারে সমস্যা হয়েছে।' : 'Server error occurred.');
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <>
      <Card className="p-4 bg-warning-soft border border-warning-line space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-warning">
            <h4 className="text-sm font-bold">
              {isBangla
                ? `সম্ভাব্য নকল রিপোর্ট শনাক্ত হয়েছে (${formatNumber(candidates.length, 'bn')})`
                : `Potential Duplicate Reports Detected (${candidates.length})`}
            </h4>
          </div>
          <span className="text-sm font-semibold px-2 py-0.5 rounded-full bg-warning-soft text-warning">
            {isBangla ? 'একই রিপোর্ট একত্র করুন' : 'Merge duplicates'}
          </span>
        </div>

        <p className="text-sm text-warning leading-relaxed">
          {isBangla
            ? 'একই ভৌগোলিক সীমার মধ্যে একই প্রজাতির প্রাণীর একাধিক রিপোর্ট পাওয়া গেছে। উদ্ধারকর্মীদের সমন্বয়ের সুবিধার্থে এগুলো একীভূত করতে পারেন।'
            : 'Multiple reports of the same species were submitted in close proximity. Compare and merge duplicates to avoid duplicated dispatch.'}
        </p>

        {mergeSuccessMsg && (
          <div className="p-2.5 rounded-lg bg-app-tinted border border-stroke-medium text-accent text-sm font-semibold">
            {mergeSuccessMsg}
          </div>
        )}

        {/* Candidate List */}
        <div className="space-y-2 pt-1">
          {candidates.map((dup) => (
            <div
              key={dup.id}
              className="p-3 rounded-xl bg-app-card border border-warning-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
            >
              <div className="flex items-start gap-3 min-w-0">
                <img
                  src={
                    dup.photos[0] ||
                    '/images/no-pet-photo.svg'
                  }
                  alt="Duplicate photo"
                  className="w-14 h-14 rounded-lg object-cover flex-shrink-0 border border-stroke-subtle"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-content-primary">
                      #{dup.id.slice(0, 8)}
                    </span>
                    <span className="text-sm px-2 py-0.5 rounded-full bg-app-elevated font-semibold uppercase text-content-primary">
                      {t(`pets:species.${dup.species}`)}
                    </span>
                    <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-app-elevated text-content-primary">
                      {formatNumber(Math.round(dup.distance_meters), isBangla ? 'bn' : 'en')} {isBangla ? 'মিটার দূরে' : 'm away'}
                    </span>
                  </div>
                  <p className="text-sm text-content-secondary truncate mt-1">
                    {dup.description || dup.area_text || (isBangla ? 'কোনো বিবরণ নেই' : 'No description')}
                  </p>
                  <p className="text-sm text-content-secondary mt-0.5">
                    {formatDateTime(dup.created_at, isBangla)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-center">
                <Button
                  variant="secondary"
                  onClick={() => handleOpenCompare(dup)}
                >
                  {isBangla ? 'তুলনা ও একীভূত' : 'Compare & Merge'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Comparison & Merge Modal */}
      {selectedCandidate && (
        <Modal
          isOpen={isComparing}
          onClose={() => setIsComparing(false)}
          title={isBangla ? 'রিপোর্ট তুলনা ও একীভূতকরণ' : 'Compare & Merge Reports'}
        >
          <div className="space-y-5 max-w-2xl">
            <p className="text-sm text-content-secondary">
              {isBangla
                ? 'উভয় রিপোর্টের ছবি ও বিবরণ যাচাই করুন। একীভূত করলে নকল রিপোর্টটি বন্ধ হবে এবং এর প্রমাণাদি বর্তমান কেসে স্থানান্তরিত হবে।'
                : 'Review details side-by-side. Merging will close the duplicate report and transfer its evidence into primary case.'}
            </p>

            {/* Side-by-Side Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Primary Report */}
              <div className="p-3.5 rounded-xl border border-stroke-medium bg-app-tinted space-y-2">
                <div className="flex items-center justify-between border-b border-stroke-medium pb-2">
                  <span className="text-sm font-bold text-accent">
                    {isBangla ? 'মূল রিপোর্ট (লক্ষ্য)' : 'Primary Report (Target)'}
                  </span>
                  <span className="text-sm font-semibold text-accent">
                    #{currentReport.id.slice(0, 8)}
                  </span>
                </div>
                <img
                  src={
                    currentReport.photos[0] ||
                    '/images/no-pet-photo.svg'
                  }
                  alt="Primary report"
                  className="w-full h-36 rounded-lg object-cover border border-stroke-medium"
                />
                <div className="text-sm space-y-1">
                  <p><span className="font-semibold">{isBangla ? 'প্রজাতি:' : 'Species:'}</span> {t(`pets:species.${currentReport.species}`)}</p>
                  <p><span className="font-semibold">{isBangla ? 'জরুরিতা:' : 'Urgency:'}</span> {currentReport.urgency}</p>
                  <p><span className="font-semibold">{isBangla ? 'এলাকা:' : 'Area:'}</span> {currentReport.area_text || '—'}</p>
                  <p className="text-sm text-content-secondary line-clamp-3">
                    <span className="font-semibold text-content-primary">{isBangla ? 'বিবরণ:' : 'Description:'}</span>{' '}
                    {currentReport.description || '—'}
                  </p>
                </div>
              </div>

              {/* Duplicate Candidate Report */}
              <div className="p-3.5 rounded-xl border border-warning-line bg-warning-soft space-y-2">
                <div className="flex items-center justify-between border-b border-warning-line pb-2">
                  <span className="text-sm font-bold text-warning">
                    {isBangla ? 'সম্ভাব্য নকল রিপোর্ট' : 'Candidate Duplicate'}
                  </span>
                  <span className="text-sm font-semibold text-warning">
                    #{selectedCandidate.id.slice(0, 8)}
                  </span>
                </div>
                <img
                  src={
                    selectedCandidate.photos[0] ||
                    '/images/no-pet-photo.svg'
                  }
                  alt="Candidate report"
                  className="w-full h-36 rounded-lg object-cover border border-warning-line"
                />
                <div className="text-sm space-y-1">
                  <p><span className="font-semibold">{isBangla ? 'প্রজাতি:' : 'Species:'}</span> {t(`pets:species.${selectedCandidate.species}`)}</p>
                  <p><span className="font-semibold">{isBangla ? 'দূরত্ব:' : 'Distance:'}</span> ~{formatNumber(Math.round(selectedCandidate.distance_meters), isBangla ? 'bn' : 'en')}m</p>
                  <p><span className="font-semibold">{isBangla ? 'এলাকা:' : 'Area:'}</span> {selectedCandidate.area_text || '—'}</p>
                  <p className="text-sm text-content-secondary line-clamp-3">
                    <span className="font-semibold text-content-primary">{isBangla ? 'বিবরণ:' : 'Description:'}</span>{' '}
                    {selectedCandidate.description || '—'}
                  </p>
                </div>
              </div>
            </div>

            {errorMessage && (
              <div className="p-2.5 rounded-lg bg-danger-soft text-danger text-sm font-semibold">
                {errorMessage}
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-3 border-t border-stroke-subtle flex items-center justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => setIsComparing(false)}
                disabled={isMerging}
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </Button>

              <Button
                variant="primary"
                onClick={handleExecuteMerge}
                disabled={isMerging}
              >
                {isMerging
                  ? isBangla ? 'একীভূত করা হচ্ছে...' : 'Merging...'
                  : isBangla ? 'একীভূত নিশ্চিত করুন' : 'Confirm Merge'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
