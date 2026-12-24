'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { CheckCircle2, X } from '@pranora/ui';
import type { RescueCaseUpdateRow } from '@pranora/api';
import { formatDateTime } from '../../lib/booking';
import { CASE_STATUS_KEY } from './caseStatus';

interface CaseUpdateTimelineProps {
  updates: (RescueCaseUpdateRow & { author_name?: string; author_role?: string })[];
}

export function CaseUpdateTimeline({ updates }: CaseUpdateTimelineProps) {
  const { t, isBangla } = useLocale();
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  if (updates.length === 0) {
    return (
      <div className="p-8 text-center rounded-xl border border-dashed border-stroke-subtle text-sm text-content-secondary bg-app-card">
        {isBangla
          ? 'এই কেসে এখনো কোনো আপডেট যুক্ত করা হয়নি।'
          : 'No case updates posted yet.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-base font-bold text-content-primary flex items-center gap-2">
        {isBangla ? 'কেস আপডেট টাইমলাইন' : 'Case Updates Timeline'}
      </h3>

      <div className="relative pl-6 space-y-6 before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-stroke-subtle">
        {updates.map((upd) => (
          <div key={upd.id} className="relative flex items-start gap-3">
            {/* Dot */}
            <div className="absolute -left-6 w-5 h-5 rounded-full bg-green-600 text-white flex items-center justify-center text-sm font-bold ring-4 ring-primary/20">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            </div>

            {/* Content Card */}
            <div className="flex-1 p-4 rounded-xl border border-stroke-subtle bg-app-card shadow-sm space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-stroke-subtle">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-base text-content-primary">
                    {upd.author_name || (isBangla ? 'উদ্ধারকারী দল' : 'Rescue Team')}
                  </span>
                </div>

                <span className="text-sm text-content-secondary">
                  {formatDateTime(upd.created_at, isBangla)}
                </span>
              </div>

              {upd.status && (
                <div className="flex items-center gap-1.5">
                  <span className="text-sm text-content-secondary">
                    {isBangla ? 'অবস্থা পরিবর্তিত হয়েছে: ' : 'Status updated to: '}
                  </span>
                  <span className="text-sm font-semibold px-2 py-0.5 rounded-full bg-app-tinted text-accent border border-stroke-medium">
                    {t(`rescue:caseStatus.${CASE_STATUS_KEY[upd.status]}`)}
                  </span>
                </div>
              )}

              {upd.note && (
                <p className="text-base text-content-primary leading-relaxed whitespace-pre-line">
                  {upd.note}
                </p>
              )}

              {upd.photos && upd.photos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pt-1">
                  {upd.photos.map((src, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedPhoto(src)}
                      className="w-16 h-16 rounded-lg overflow-hidden border border-stroke-subtle flex-shrink-0 hover:opacity-90"
                    >
                      <img src={src} alt={isBangla ? 'আপডেটের ছবি' : 'Update photo'} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox / Full Photo Preview Modal */}
      {selectedPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setSelectedPhoto(null)}
        >
          <div className="relative max-w-2xl max-h-[85vh] rounded-2xl overflow-hidden bg-black">
            <img src={selectedPhoto} alt={isBangla ? 'আপডেটের ছবি' : 'Update photo'} className="w-full h-full object-contain" />
            <button
              type="button"
              onClick={() => setSelectedPhoto(null)}
              aria-label={isBangla ? 'বন্ধ করুন' : 'Close'}
              className="absolute top-3 right-3 bg-white/80 text-black rounded-full w-12 h-12 flex items-center justify-center font-bold text-sm"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
