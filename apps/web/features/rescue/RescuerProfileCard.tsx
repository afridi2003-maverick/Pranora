'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  Card,
  Button,
  Dog,
  Cat,
  Rabbit,
  Sparkles,
  Circle,
  Target,
  PawPrint,
  Check,
} from '@pranora/ui';
import type { SpeciesType } from '@pranora/types';

interface RescuerProfileCardProps {
  initialAvailable?: boolean;
  initialRadiusKm?: number;
  initialSpecies?: SpeciesType[];
  districtName?: string;
  onSave?: (profile: {
    isAvailable: boolean;
    radiusKm: number;
    species: SpeciesType[];
  }) => Promise<void>;
}

export function RescuerProfileCard({
  initialAvailable = true,
  initialRadiusKm = 5,
  initialSpecies = ['dog', 'cat'],
  districtName,
  onSave,
}: RescuerProfileCardProps) {
  const { t, isBangla } = useLocale();

  const [isAvailable, setIsAvailable] = useState(initialAvailable);
  const [radiusKm, setRadiusKm] = useState(initialRadiusKm);
  const [species, setSpecies] = useState<SpeciesType[]>(initialSpecies);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const RADIUS_OPTIONS = [3, 5, 10, 15, 25];

  const SPECIES_LIST: { id: SpeciesType; bn: string; en: string; icon: React.ReactNode }[] = [
    { id: 'dog', bn: 'কুকুর', en: 'Dog', icon: <Dog className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
    { id: 'cat', bn: 'বিড়াল', en: 'Cat', icon: <Cat className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
    { id: 'rabbit', bn: 'খরগোশ', en: 'Rabbit', icon: <Rabbit className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
    { id: 'other', bn: 'অন্যান্য', en: 'Other', icon: <Sparkles className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
  ];

  const toggleSpecies = (sp: SpeciesType) => {
    setSpecies((prev) => {
      if (prev.includes(sp)) {
        if (prev.length <= 1) return prev;
        return prev.filter((s) => s !== sp);
      }
      return [...prev, sp];
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    setSaveError(null);
    try {
      if (onSave) {
        await onSave({ isAvailable, radiusKm, species });
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      const needsLocation = err instanceof Error && err.message === t('rescue:rescuer.needLocation');
      setSaveError(needsLocation ? err.message : t('common:load.actionFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="p-5 mb-6 border border-stroke-subtle shadow-sm bg-app-card rounded-2xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stroke-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-content-primary">
              {isBangla ? 'উদ্ধারকারী প্রাপ্যতা ও কভারেজ এলাকা' : 'Rescuer Availability & Coverage'}
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                isAvailable
                  ? 'bg-app-tinted text-accent'
                  : 'bg-app-elevated text-content-secondary'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isAvailable ? 'bg-green-500 animate-pulse' : 'bg-content-disabled'}`} />
              {isAvailable
                ? isBangla ? 'অনলাইন / প্রস্তুত' : 'Online / Ready'
                : isBangla ? 'অফলাইন / অনুপলব্ধ' : 'Offline / Away'}
            </span>
          </div>
          <p className="text-xs text-content-secondary mt-0.5">
            {districtName ? `${districtName} • ` : ''}
            {isBangla
              ? 'জরুরি কেস অফার পাওয়ার জন্য আপনার এলাকা ও প্রাপ্যতা নির্ধারণ করুন।'
              : 'Set your coverage range and status to receive dispatch offers.'}
          </p>
        </div>

        {/* Quick Availability Switch */}
        <button
          type="button"
          onClick={() => setIsAvailable(!isAvailable)}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm ${
            isAvailable
              ? 'bg-green-600 hover:bg-green-700 text-white'
              : 'bg-app-elevated hover:opacity-90 text-content-primary'
          }`}
        >
          <span>{isAvailable ? <Circle className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> : <Circle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}</span>
          <span>
            {isAvailable
              ? isBangla ? 'প্রাপ্য (সক্রিয়)' : 'Available (Active)'
              : isBangla ? 'অনুপলব্ধ (বিরতি)' : 'Unavailable (Break)'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
        {/* Coverage Radius */}
        <div>
          <label className="block text-xs font-semibold text-content-primary mb-1.5">
            <Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'অপারেশনাল কভারেজ ব্যাসার্ধ' : 'Coverage Radius'}
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {RADIUS_OPTIONS.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setRadiusKm(km)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  radiusKm === km
                    ? 'bg-green-600 text-white shadow-sm ring-2 ring-primary/20'
                    : 'bg-app-elevated text-content-primary hover:opacity-90'
                }`}
              >
                {formatNumber(km, isBangla ? 'bn' : 'en')} {isBangla ? 'কিমি' : 'km'}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-content-secondary">
            {isBangla
              ? `আপনার বেস পয়েন্ট থেকে ${formatNumber(radiusKm, 'bn')} কিমি দূরত্বের ভেতরের কেসগুলো আপনাকে অফার করা হবে।`
              : `Dispatches within ${radiusKm} km of your base coordinates will be routed to you.`}
          </p>
        </div>

        {/* Supported Species */}
        <div>
          <label className="block text-xs font-semibold text-content-primary mb-1.5">
            <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'উদ্ধারযোগ্য প্রাণী প্রজাতি' : 'Supported Species'}
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {SPECIES_LIST.map((sp) => {
              const active = species.includes(sp.id);
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => toggleSpecies(sp.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 ${
                    active
                      ? 'bg-app-tinted text-primary border border-stroke-medium'
                      : 'bg-app-elevated text-content-secondary border border-transparent'
                  }`}
                >
                  <span>{sp.icon}</span>
                  <span>{isBangla ? sp.bn : sp.en}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-content-secondary">
            {isBangla
              ? 'যে সকল প্রাণীর চিকিৎসায় বা উদ্ধারে আপনার অভিজ্ঞতা ও প্রস্তুতি রয়েছে।'
              : 'Species you are equipped and willing to rescue.'}
          </p>
        </div>
      </div>

      {/* Save Button */}
      <div className="mt-4 pt-3 border-t border-stroke-subtle flex items-center justify-between">
        {saveError ? (
          <span role="alert" className="text-sm text-danger">{saveError}</span>
        ) : saveSuccess ? (
          <span className="text-xs text-accent font-semibold flex items-center gap-1">
            <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'প্রোফাইল সেটিংস সংরক্ষিত হয়েছে' : 'Coverage profile updated'}
          </span>
        ) : (
          <span className="text-[11px] text-content-secondary">
            {isBangla ? 'পরিবর্তন করার পর সংরক্ষণ করুন' : 'Remember to save changes'}
          </span>
        )}

        <Button
          variant="primary"
          size="sm"
          disabled={isSaving}
          onClick={handleSave}
        >
          {isSaving
            ? isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
            : isBangla ? 'সেটিংস সংরক্ষণ' : 'Save Settings'}
        </Button>
      </div>
    </Card>
  );
}
