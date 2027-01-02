'use client';

import React from 'react';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { Button, Card, Clock, Eye, Lock, MapPin } from '@pranora/ui';
import type { LostFoundBoardItem } from '@pranora/api';

interface LostFoundCardProps {
  item: LostFoundBoardItem;
  onOpenSightingModal: (item: LostFoundBoardItem) => void;
  /** Only for admins, and only for a notice of a lost pet. */
  onRemove?: (item: LostFoundBoardItem) => void;
}

export function LostFoundCard({ item, onOpenSightingModal, onRemove }: LostFoundCardProps) {
  const { t, isBangla, locale } = useLocale();

  const isLost = item.kind === 'lost';
  const photo = item.photos && item.photos.length > 0
    ? item.photos[0]
    : '/images/no-pet-photo.svg';

  return (
    <Card className="overflow-hidden border border-stroke-subtle hover:border-primary transition-all duration-200 flex flex-col justify-between rounded-2xl bg-app-card shadow-sm">
      <div>
        {/* Photo Container */}
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-app-elevated">
          <img
            src={photo}
            alt={item.description || 'Lost/Found Animal'}
            className="w-full h-full object-cover"
          />

          {/* Badges on top of photo */}
          <div className="absolute top-3 left-3 flex gap-2">
            <span
              className={`px-2.5 py-1 text-sm font-bold rounded-full shadow-sm ${
                isLost
                  ? 'bg-emergency-600 text-white'
                  : 'bg-green-600 text-white'
              }`}
            >
              {isLost
                ? isBangla ? 'হারানো প্রাণী' : 'Lost Pet'
                : isBangla ? 'পাওয়া গেছে' : 'Found Pet'}
            </span>
            <span className="px-2.5 py-1 text-sm font-semibold rounded-full bg-black/60 backdrop-blur-sm text-white">
              {t(`pets:species.${item.species}`)}
            </span>
          </div>

          <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-sm">
            {formatDateTime(item.created_at, locale)}
          </div>
        </div>

        {/* Content Details */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm text-content-secondary">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-content-primary">
                {item.area_text || (isBangla ? 'নিকটবর্তী এলাকা' : 'Nearby Area')}
              </span>
            </div>
            <span className="shrink-0 text-sm px-2 py-0.5 rounded-full bg-app-elevated text-content-secondary" title={isBangla ? 'গোপনীয়তার জন্য আনুমানিক অবস্থান' : 'Approximate, for privacy'}>
              {isBangla ? '~১ কিমি এলাকা' : '~1 km area'}
            </span>
          </div>

          {item.last_seen_at && (
            <p className="flex items-center gap-1.5 text-sm text-content-secondary">
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              {isBangla ? 'সর্বশেষ দেখা: ' : 'Last seen: '}
              {formatDateTime(item.last_seen_at, locale)}
            </p>
          )}

          {item.description && (
            <p className="text-sm text-content-primary line-clamp-3 leading-relaxed">
              {item.description}
            </p>
          )}

          {/* Privacy Note */}
          <p className="flex items-start gap-1.5 text-sm text-content-secondary">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isBangla
              ? 'নিরাপত্তার জন্য ফোন নম্বর ও সঠিক অবস্থান গোপন রাখা হয়েছে।'
              : 'Exact GPS location and phone numbers are hidden for safety.'}
            </span>
          </p>
        </div>
      </div>

      {/* Action Footer */}
      <div className="space-y-2 p-4 pt-0">
        <Button
          variant="secondary"
          size="sm"
          className="w-full flex items-center justify-center gap-1.5 font-bold"
          onClick={() => onOpenSightingModal(item)}
        >
          <Eye className="h-4 w-4" aria-hidden="true" />
          <span>{isBangla ? 'আমি দেখেছি / সন্ধান দিন' : "I've Seen It / Report Sighting"}</span>
        </Button>
        {onRemove && isLost && (
          <Button variant="danger" size="sm" className="w-full" onClick={() => onRemove(item)}>
            {t('rescue:lost.remove')}
          </Button>
        )}
      </div>
    </Card>
  );
}
