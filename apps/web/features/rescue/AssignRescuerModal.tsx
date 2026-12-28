'use client';

import React, { useState, useEffect } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Modal, Button, Input, MapPin, Target, Check, Car, Star } from '@pranora/ui';
import type { RescuerProfileBrief } from './assignmentMockData';

interface AssignRescuerModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseId: string;
  reportSpecies?: string;
  reportArea?: string;
  lat?: number;
  lng?: number;
  onAssign: (caseId: string, rescuerId: string) => Promise<{ success: boolean; error?: string }>;
  onFindNearby: (params: { lat: number; lng: number; radius_m?: number }) => Promise<RescuerProfileBrief[]>;
}

export function AssignRescuerModal({
  isOpen,
  onClose,
  caseId,
  reportSpecies,
  reportArea,
  lat,
  lng,
  onAssign,
  onFindNearby,
}: AssignRescuerModalProps) {
  const { t, isBangla } = useLocale();
  const [search, setSearch] = useState('');
  const [radiusFilterKm, setRadiusFilterKm] = useState<number | 'all'>('all');
  const [activeList, setActiveList] = useState<RescuerProfileBrief[]>([]);
  const [isSubmittingId, setIsSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!isOpen || lat == null || lng == null) return;
    const radiusM = radiusFilterKm === 'all' ? undefined : radiusFilterKm * 1000;
    onFindNearby({ lat, lng, radius_m: radiusM })
      .then((items) => {
        if (active) setActiveList(items);
      })
      .catch(() => {
        if (!active) return;
        setActiveList([]);
        setError(t('common:load.failed'));
      });
    return () => {
      active = false;
    };
  }, [isOpen, lat, lng, onFindNearby, radiusFilterKm, t]);

  const filteredRescuers = activeList
    .filter((r) => {
      if (radiusFilterKm !== 'all' && r.distance_meters != null) {
        if (r.distance_meters > radiusFilterKm * 1000) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.name_bn.includes(q) ||
        r.district_name_en?.toLowerCase().includes(q) ||
        r.district_name_bn?.includes(q)
      );
    })
    .sort((a, b) => {
      if (a.distance_meters != null && b.distance_meters != null) {
        return a.distance_meters - b.distance_meters;
      }
      return 0;
    });

  const handleAssignClick = async (rescuerId: string) => {
    setIsSubmittingId(rescuerId);
    setError(null);
    try {
      const res = await onAssign(caseId, rescuerId);
      if (res.success) {
        onClose();
      } else if (res.error) {
        setError(res.error);
      }
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setIsSubmittingId(null);
    }
  };

  const RADIUS_PILLS: (number | 'all')[] = ['all', 5, 10, 25];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isBangla ? 'নিকটস্থ উদ্ধারকারী নিয়োগ করুন' : 'Assign Nearby Rescuer'}
    >
      <div className="space-y-4 max-w-lg">
        {/* Case Context Header */}
        <div className="p-3 rounded-xl bg-app-elevated border border-stroke-subtle text-xs space-y-1">
          <p className="font-semibold text-content-primary">
            {isBangla ? 'কেস আইডি: ' : 'Case ID: '}
            <span className="font-mono">{caseId}</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {reportSpecies && (
              <p className="text-content-secondary">
                {isBangla ? 'প্রাণী: ' : 'Animal: '}
                <span className="font-semibold capitalize text-content-primary">{reportSpecies}</span>
              </p>
            )}
            {reportArea && (
              <p className="text-content-secondary">
                <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {reportArea}
              </p>
            )}
            {lat != null && lng != null && (
              <span className="text-[11px] text-accent font-medium">
                <Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'জিপিএস সক্রিয়' : 'GPS Active'}
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-danger-soft border border-danger-line text-danger text-xs">
            {error}
          </div>
        )}

        {/* Spatial Distance Filter Bar */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-content-primary">
            {isBangla ? 'দূরত্ব ফিল্টার:' : 'Radius filter:'}
          </span>
          <div className="flex gap-1">
            {RADIUS_PILLS.map((p) => (
              <button
                key={String(p)}
                type="button"
                onClick={() => setRadiusFilterKm(p)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  radiusFilterKm === p
                    ? 'bg-green-600 text-white shadow-sm'
                    : 'bg-app-elevated text-content-secondary hover:opacity-90'
                }`}
              >
                {p === 'all'
                  ? isBangla ? 'সকল' : 'All'
                  : `${formatNumber(p, isBangla ? 'bn' : 'en')} ${isBangla ? 'কিমি' : 'km'}`}
              </button>
            ))}
          </div>
        </div>

        {/* Search */}
        <Input
          placeholder={
            isBangla
              ? 'উদ্ধারকারীর নাম বা এলাকা দিয়ে খুঁজুন...'
              : 'Search rescuer by name or coverage district...'
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {/* Rescuers List */}
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {filteredRescuers.map((rescuer) => {
            const isBusy = rescuer.active_cases_count >= 2 || !rescuer.is_available;
            const isThisSubmitting = isSubmittingId === rescuer.id;
            const coversSpecies =
              reportSpecies &&
              rescuer.species?.some((s) => reportSpecies.toLowerCase().includes(s.toLowerCase()));

            return (
              <div
                key={rescuer.id}
                className="p-3 rounded-xl border border-stroke-subtle bg-app-card flex items-center justify-between gap-3 hover:border-primary transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-sm text-content-primary">
                      {isBangla ? rescuer.name_bn : rescuer.name}
                    </span>
                    <span className="text-primary text-xs" title="Verified Rescuer">
                      <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
                    </span>

                    {rescuer.distance_meters != null && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-app-elevated text-content-primary border border-stroke-medium">
                        <Car className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {formatNumber((rescuer.distance_meters / 1000), isBangla ? 'bn' : 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} {isBangla ? 'কিমি দূরে' : 'km away'}
                      </span>
                    )}

                    {rescuer.radius_km != null && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-app-elevated text-content-secondary">
                        <Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {formatNumber(rescuer.radius_km, isBangla ? 'bn' : 'en')} {isBangla ? 'কিমি কভারেজ' : 'km range'}
                      </span>
                    )}
                  </div>

                  {rescuer.district_name_en && (
                    <p className="text-xs text-content-secondary">
                      <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? rescuer.district_name_bn : rescuer.district_name_en}
                    </p>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                        rescuer.active_cases_count === 0
                          ? 'bg-app-tinted text-accent'
                          : 'bg-warning-soft text-warning'
                      }`}
                    >
                      {isBangla
                        ? `${formatNumber(rescuer.active_cases_count, 'bn')}টি সক্রিয় কেস`
                        : `${rescuer.active_cases_count} active cases`}
                    </span>

                    {!rescuer.is_available && (
                      <span className="text-[11px] text-content-secondary italic">
                        {isBangla ? '(অনুপলব্ধ)' : '(Unavailable)'}
                      </span>
                    )}

                    {coversSpecies && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-app-tinted text-accent font-medium">
                        <Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {isBangla ? 'উপযুক্ত প্রজাতি' : 'Species match'}
                      </span>
                    )}
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  disabled={isThisSubmitting || Boolean(isSubmittingId)}
                  onClick={() => handleAssignClick(rescuer.id)}
                >
                  {isThisSubmitting
                    ? isBangla ? 'নিয়োগ হচ্ছে...' : 'Assigning...'
                    : isBusy
                    ? isBangla ? 'তবুও নিয়োগ' : 'Assign Anyway'
                    : isBangla ? 'নিয়োগ দিন' : 'Assign'}
                </Button>
              </div>
            );
          })}

          {filteredRescuers.length === 0 && (
            <p className="text-xs text-content-secondary text-center py-4">
              {isBangla
                ? 'কোনো উদ্ধারকারী খুঁজে পাওয়া যায়নি।'
                : 'No verified rescuers found matching query or distance.'}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="pt-2 border-t border-stroke-subtle flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {isBangla ? 'বাতিল' : 'Cancel'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

