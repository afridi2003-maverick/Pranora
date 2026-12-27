'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, SearchBar, Hospital, MapIcon, MapPin, Star } from '@pranora/ui';
import { getAllMockClinics, listClinics, type ClinicFullDetail } from '@pranora/api';
import { useLiveData } from '../../../hooks/useLiveData';
import { LoadGate } from '../../../components/LoadGate';

export default function ClinicsDirectoryPage() {
  const router = useRouter();
  const { t, isBangla, locale } = useLocale();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'govt' | 'private' | '24h' | 'emergency'>('all');
  const [allClinics, , loadState] = useLiveData<ClinicFullDetail[]>(listClinics, {
    empty: [],
    sample: getAllMockClinics,
    requireAuth: false,
  });

  const filteredClinics = allClinics.filter((item: ClinicFullDetail) => {
    const name = (isBangla ? item.provider.nameBn : item.provider.nameEn) || item.provider.nameEn || '';
    const address = (isBangla ? item.location.addressBn : item.location.addressEn) || item.location.addressEn || '';
    const matchesSearch =
      name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      address.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (filterType === 'govt') return item.provider.isGovernment;
    if (filterType === 'private') return !item.provider.isGovernment;
    if (filterType === '24h') return item.location.is24h;
    if (filterType === 'emergency') return item.location.hasEmergency;
    return true;
  });

  return (
    <div className="min-h-screen bg-app-bg py-8 px-4 text-content-primary">
      <main className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold font-bangla text-accent flex items-center gap-2">
            <span><Hospital className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{isBangla ? 'পশু চিকিৎসা কেন্দ্র ও হাসপাতালসমূহ' : 'Veterinary Clinics & Hospitals'}</span>
          </h1>
          <p className="text-sm text-content-secondary mt-1 font-bangla">
            {isBangla
              ? 'ঢাকার শীর্ষস্থানীয় রেজিস্টার্ড পেট ক্লিনিক ও সরকারি পশু হাসপাতালসমূহ'
              : 'Verified pet clinics and government veterinary hospitals across Dhaka'}
          </p>
          <Link
            href={`/${locale}/map`}
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-stroke-medium bg-app-card px-4 text-base font-semibold text-content-primary transition-colors hover:border-stroke-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
          >
            <MapIcon className="h-5 w-5 text-accent" aria-hidden="true" />
            {t('map:map.seeOnMap')}
          </Link>
        </div>

        {/* Search & Filter Chips */}
        <div className="space-y-3 mb-6">
          <SearchBar
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={isBangla ? 'ক্লিনিকের নাম বা এলাকা লিখে খুঁজুন (উদা: ধানমন্ডি, গুলশান)...' : 'Search by clinic name or area (e.g. Dhanmondi, Gulshan)...'}
            onClear={() => setSearchTerm('')}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Chip
              label={isBangla ? 'সকল ক্লিনিক' : 'All'}
              isSelected={filterType === 'all'}
              onSelect={() => setFilterType('all')}
            />
            <Chip
              label={isBangla ? 'সরকারি হাসপাতাল' : 'Government'}
              isSelected={filterType === 'govt'}
              onSelect={() => setFilterType('govt')}
            />
            <Chip
              label={isBangla ? 'বেসরকারি ক্লিনিক' : 'Private'}
              isSelected={filterType === 'private'}
              onSelect={() => setFilterType('private')}
            />
            <Chip
              label={isBangla ? '২৪/৭ খোলা' : '24/7 Open'}
              isSelected={filterType === '24h'}
              onSelect={() => setFilterType('24h')}
            />
            <Chip
              label={isBangla ? 'জরুরি সেবা' : 'Emergency'}
              isSelected={filterType === 'emergency'}
              onSelect={() => setFilterType('emergency')}
            />
          </div>
        </div>

        {/* Clinic Cards List */}
        <LoadGate state={loadState}>
        {filteredClinics.length === 0 && (
          <p className="py-12 text-center text-content-secondary">
            {isBangla ? 'কোনো ক্লিনিক পাওয়া যায়নি' : 'No clinics found'}
          </p>
        )}
        <div className="space-y-4">
          {filteredClinics.map((clinic) => {
            const name = (isBangla ? clinic.provider.nameBn : clinic.provider.nameEn) || clinic.provider.nameEn;
            const address = (isBangla ? clinic.location.addressBn : clinic.location.addressEn) || clinic.location.addressEn;
            const photo = clinic.location.photos[0] || '/images/no-photo.svg';

            return (
              <Card
                key={clinic.location.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center hover:shadow-md transition cursor-pointer border border-stroke-subtle"
                onClick={() => router.push(`/${locale}/clinics/${clinic.location.id}`)}
              >
                {/* Thumbnail */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo}
                  alt={name ?? ''}
                  className="w-full sm:w-36 h-28 rounded-xl object-cover shrink-0"
                />

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h2 className="text-lg font-bold font-bangla text-content-primary truncate">
                      {name}
                    </h2>
                    {clinic.provider.isGovernment ? (
                      <span className="text-[10px] bg-app-elevated text-content-primary font-semibold px-2 py-0.5 rounded-full">
                        {isBangla ? 'সরকারি' : 'Govt'}
                      </span>
                    ) : (
                      <span className="text-[10px] bg-app-elevated text-content-primary font-semibold px-2 py-0.5 rounded-full">
                        {isBangla ? 'বেসরকারি' : 'Private'}
                      </span>
                    )}
                    {clinic.location.is24h && (
                      <span className="text-[10px] bg-app-tinted text-accent font-semibold px-2 py-0.5 rounded-full">
                        {isBangla ? '২৪/৭' : '24/7'}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-content-secondary font-bangla mb-2 flex items-center gap-1 truncate">
                    <span><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                    <span>{address}</span>
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-bangla text-content-secondary">
                    <span className="text-warning font-bold flex items-center gap-1">
                      <Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {formatNumber(clinic.provider.ratingAvg, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ({formatNumber(clinic.provider.ratingCount, locale)})
                    </span>
                    {clinic.vets.length > 0 && (
                      <span>
                        • {formatNumber(clinic.vets.length, locale)} {isBangla ? 'জন রেজিস্টার্ড ভেট' : 'registered vets'}
                      </span>
                    )}
                    {(clinic.vets[0]?.consultationFee ?? clinic.services[0]?.price) != null && (
                      <span className="text-accent font-semibold">
                        • {isBangla ? 'ফি: ৳' : 'Fee: ৳'}
                        {formatNumber(
                          clinic.vets[0]?.consultationFee ?? clinic.services[0]?.price ?? 0,
                          locale
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {/* Action CTA */}
                <div className="sm:self-center shrink-0 w-full sm:w-auto mt-2 sm:mt-0">
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full sm:w-auto font-bangla"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/${locale}/clinics/${clinic.location.id}`);
                    }}
                  >
                    {isBangla ? 'বিস্তারিত দেখুন →' : 'View Detail →'}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
        </LoadGate>
      </main>
    </div>
  );
}
