'use client';

import React from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Card, Button, Target, MapPin, Cake, Syringe, Scissors } from '@pranora/ui';
import type { AdoptionMatch } from '@pranora/validation';
import { DISTRICT_MAP } from '../../lib/districts';
import { formatAge } from './AdoptionCard';

interface SmartMatchCardProps {
  match: AdoptionMatch;
  onSelect: (match: AdoptionMatch) => void;
}

export function SmartMatchCard({ match, onSelect }: SmartMatchCardProps) {
  const { isBangla } = useLocale();

  const title = isBangla
    ? match.title_bn || match.title_en || 'প্রাণী'
    : match.title_en || match.title_bn || 'Animal';

  const district = DISTRICT_MAP[match.district_id]
    ? isBangla
      ? DISTRICT_MAP[match.district_id]?.bn
      : DISTRICT_MAP[match.district_id]?.en
    : isBangla
    ? 'বাংলাদেশ'
    : 'Bangladesh';

  const photo = match.photos[0] || '/images/no-pet-photo.svg';

  const scoreColor =
    match.score >= 85
      ? 'bg-green-600 text-white'
      : match.score >= 70
      ? 'bg-warning-solid text-white'
      : 'bg-green-600 text-white';

  const speciesMap: Record<string, { bn: string; en: string }> = {
    dog: { bn: 'কুকুর', en: 'Dog' },
    cat: { bn: 'বিড়াল', en: 'Cat' },
    bird: { bn: 'পাখি', en: 'Bird' },
    rabbit: { bn: 'খরগোশ', en: 'Rabbit' },
    other: { bn: 'অন্যান্য', en: 'Other' },
  };
  const genderMap: Record<string, { bn: string; en: string }> = {
    male: { bn: 'পুরুষ', en: 'Male' },
    female: { bn: 'স্ত্রী', en: 'Female' },
    unknown: { bn: 'অজানা', en: 'Unknown' },
  };
  const speciesLabel = speciesMap[match.species] ?? speciesMap.other!;
  const genderLabel = genderMap[match.gender] ?? genderMap.unknown!;

  return (
    <Card className="overflow-hidden flex flex-col h-full bg-app-card border-stroke-subtle hover:shadow-md transition-shadow group">
      {/* Photo Container */}
      <div className="relative aspect-[4/3] w-full bg-app-elevated overflow-hidden">
        <img
          src={photo}
          alt={title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {/* Match Score Badge */}
        <div className="absolute top-3 left-3 flex items-center gap-1">
          <span className={`px-2.5 py-1 text-xs font-bold rounded-full shadow-md ${scoreColor}`}>
            <Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? `${formatNumber(match.score, 'bn')}% মিল` : `${match.score}% Match`}
          </span>
        </div>

        {/* Species & Gender Badge */}
        <div className="absolute bottom-3 left-3 flex gap-1">
          <span className="bg-black/60 backdrop-blur-sm text-white text-[11px] font-medium px-2 py-0.5 rounded-md">
            {isBangla ? speciesLabel.bn : speciesLabel.en}
          </span>
          <span className="bg-black/60 backdrop-blur-sm text-white text-[11px] font-medium px-2 py-0.5 rounded-md">
            {isBangla ? genderLabel.bn : genderLabel.en}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-content-primary line-clamp-1 mb-1" title={title}>
            {title}
          </h3>
          <p className="text-xs text-content-secondary flex items-center gap-2">
            <span><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {district}</span>
            <span>•</span>
            <span><Cake className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {formatAge(match.age_months, isBangla)}</span>
          </p>

          {/* Health tags */}
          <div className="flex flex-wrap gap-1 mt-2.5">
            {match.is_vaccinated && (
              <span className="text-[11px] px-2 py-0.5 bg-app-tinted text-accent rounded font-medium">
                <Syringe className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'ভ্যাকসিনেটেড' : 'Vaccinated'}
              </span>
            )}
            {match.is_neutered && (
              <span className="text-[11px] px-2 py-0.5 bg-app-elevated text-content-primary rounded font-medium">
                <Scissors className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'নিউটার্ড' : 'Neutered'}
              </span>
            )}
          </div>
        </div>

        {/* CTA */}
        <div className="pt-2 border-t border-stroke-subtle">
          <Button
            variant="primary"
            size="sm"
            className="w-full"
            onClick={() => onSelect(match)}
          >
            {isBangla ? 'বিস্তারিত ও দত্তক আবেদন' : 'View & Adopt'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
