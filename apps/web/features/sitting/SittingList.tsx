'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  Card,
  Button,
  Check,
  PawPrint,
  ClipboardList,
  Search,
  Star,
  MapPin,
  Phone,
} from '@pranora/ui';
import {
  SitterProfile,
  SittingServiceType,
  listSitters,
} from '@pranora/api';
import { BookSittingModal } from './BookSittingModal';
import { SittingBookings } from './SittingBookings';
import { WorkerJobsLink } from './WorkerJobsLink';
import { useLiveData } from '../../hooks/useLiveData';
import { LoadGate } from '../../components/LoadGate';
import { pickLanguage } from '../../lib/bilingual';

export function SittingList() {
  const { t, isBangla } = useLocale();

  const [activeTab, setActiveTab] = useState<'sitters' | 'myBookings'>('sitters');
  const [selectedService, setSelectedService] = useState<SittingServiceType | 'all'>('all');
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Booking Modal
  const [selectedSitterForBooking, setSelectedSitterForBooking] = useState<SitterProfile | null>(null);
  const [refreshBookingsTrigger, setRefreshBookingsTrigger] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const filters = {
    service_type: selectedService === 'all' ? undefined : selectedService,
    area: selectedArea === 'all' ? undefined : selectedArea,
    search: searchQuery.trim() || undefined,
  };
  const [sitters, , loadState] = useLiveData<SitterProfile[]>(
    (client) => listSitters(client, filters),
    {
      empty: [],
      sample: () => listSitters(null, filters),
      deps: [selectedService, selectedArea, searchQuery],
      requireAuth: false,
    }
  );

  const handleBookingSuccess = () => {
    setToastMessage(t('sitting:modal.successToast'));
    setRefreshBookingsTrigger((prev) => prev + 1);
    setActiveTab('myBookings');
    setTimeout(() => setToastMessage(null), 4000);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-green-600 text-white px-5 py-3 rounded-xl shadow-xl flex items-center space-x-2 animate-in slide-in-from-top-4">
          <span><Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="text-center max-w-2xl mx-auto mb-8">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-app-tinted border border-stroke-medium text-accent text-xs font-semibold mb-3">
          <span><PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <span>{isBangla ? 'ভেরিফায়েড পেট কেয়ারার্স' : 'Verified Pet Care'}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-content-primary tracking-tight mb-2">
          {t('sitting:pageTitle')}
        </h1>
        <p className="text-content-secondary text-sm sm:text-base">
          {t('sitting:pageSubtitle')}
        </p>

        {/* Tab switch */}
        <div className="flex justify-center mt-6">
          <div className="bg-app-elevated p-1 rounded-xl inline-flex">
            <button
              onClick={() => setActiveTab('sitters')}
              className={`px-5 py-2 text-sm font-bold rounded-lg transition-all ${
                activeTab === 'sitters'
                  ? 'bg-app-card text-accent shadow-sm'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {t('sitting:tabs.sitters')}
            </button>
            <button
              onClick={() => setActiveTab('myBookings')}
              className={`px-5 py-2 text-sm font-bold rounded-lg transition-all ${
                activeTab === 'myBookings'
                  ? 'bg-app-card text-accent shadow-sm'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              <ClipboardList className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {t('sitting:tabs.myBookings')}
            </button>
          </div>
        </div>
        <WorkerJobsLink />
      </div>

      {activeTab === 'myBookings' ? (
        <SittingBookings onRefreshTrigger={refreshBookingsTrigger} />
      ) : (
        <>
          {/* Filters Bar */}
          <div className="bg-app-card p-4 rounded-2xl border border-stroke-subtle shadow-sm mb-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <input
                  type="text"
                  placeholder={t('sitting:searchPlaceholder')}
                  aria-label={t('sitting:searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-stroke-medium px-4 py-2.5 text-sm focus:border-stroke-active focus:outline-none"
                />
              </div>

              {/* Area select */}
              <div className="w-full sm:w-48">
                <select aria-label={isBangla ? 'এলাকা' : 'Area'}
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                  className="w-full rounded-xl border border-stroke-medium px-3 py-2.5 text-sm focus:border-stroke-active focus:outline-none bg-app-card text-content-primary"
                >
                  <option value="all">{t('sitting:areaFilter.all')}</option>
                  <option value="ধানমন্ডি">{isBangla ? 'ধানমন্ডি' : 'Dhanmondi'}</option>
                  <option value="গুলশান">{isBangla ? 'গুলশান' : 'Gulshan'}</option>
                  <option value="উত্তরা">{isBangla ? 'উত্তরা' : 'Uttara'}</option>
                  <option value="মিরপুর">{isBangla ? 'মিরপুর' : 'Mirpur'}</option>
                </select>
              </div>
            </div>

            {/* Service Type Filter Chips */}
            <div className="flex flex-wrap gap-2 pt-1 border-t border-stroke-subtle">
              {(
                [
                  'all',
                  'sitting_hourly',
                  'dog_walking',
                  'day_sitting',
                  'overnight',
                ] as const
              ).map((type) => (
                <button
                  key={type}
                  onClick={() => setSelectedService(type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    selectedService === type
                      ? 'bg-green-600 text-white shadow-sm'
                      : 'bg-app-elevated text-content-primary hover:opacity-90'
                  }`}
                >
                  {t(`sitting:serviceTypes.${type}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Sitters Grid */}
          <LoadGate state={loadState}>
          {sitters.length === 0 ? (
            <div className="py-16 text-center bg-app-elevated rounded-2xl border border-dashed border-stroke-subtle">
              <span className="text-5xl block mb-3"><Search className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
              <h4 className="text-lg font-bold text-content-primary mb-1">
                {t('sitting:emptySitters')}
              </h4>
              <p className="text-sm text-content-secondary">
                {isBangla
                  ? 'অন্য এলাকা বা সেবা নির্বাচন করে পুনরায় চেষ্টা করুন।'
                  : 'Try selecting a different service type or neighborhood.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {sitters.map((s) => (
                <Card
                  key={s.id}
                  className="p-6 border border-stroke-subtle hover:border-stroke-medium hover:shadow-lg transition-all bg-app-card flex flex-col justify-between"
                >
                  <div>
                    {/* Top row */}
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="flex min-w-0 items-center space-x-3">
                        <div className="w-14 h-14 rounded-2xl bg-app-tinted text-accent flex items-center justify-center text-2xl font-black shadow-inner">
                          {s.full_name_en.charAt(0)}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2">
                            <h3 className="font-bold text-lg text-content-primary">
                              {isBangla ? s.full_name_bn : s.full_name_en}
                            </h3>
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-app-tinted text-accent"
                              title={t('sitting:sitterCard.verified')}
                            >
                              <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'যাচাইকৃত' : 'Verified'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-content-secondary mt-0.5">
                            <span className="text-warning font-bold"><Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {formatNumber(s.rating, isBangla ? 'bn' : 'en')}</span>
                            <span>({formatNumber(s.review_count, isBangla ? 'bn' : 'en')} {isBangla ? 'রিভিউ' : 'reviews'})</span>
                            <span>•</span>
                            <span>{t('sitting:sitterCard.experience', {
                              years: formatNumber(s.experience_years, isBangla ? 'bn' : 'en'),
                            })}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-2xl font-black text-accent">
                          ৳{formatNumber(s.hourly_rate, isBangla ? 'bn' : 'en')}
                        </span>
                        <span className="text-xs text-content-secondary block">
                          {t('sitting:sitterCard.hourly')}
                        </span>
                      </div>
                    </div>

                    {/* Bio */}
                    <p className="text-sm text-content-secondary mt-4 leading-relaxed line-clamp-3">
                      {isBangla ? s.bio_bn : s.bio_en}
                    </p>

                    {/* Services Tags */}
                    <div className="mt-4">
                      <span className="text-xs font-semibold text-content-secondary block mb-1.5">
                        {t('sitting:sitterCard.servicesTitle')}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {s.service_types.map((st) => (
                          <span
                            key={st}
                            className="px-2 py-0.5 rounded-md bg-app-elevated text-content-primary text-xs font-medium"
                          >
                            {t(`sitting:serviceTypes.${st}`)}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Areas Coverage */}
                    <div className="mt-3">
                      <span className="text-xs font-semibold text-content-secondary block mb-1">
                        {t('sitting:sitterCard.areasTitle')}
                      </span>
                      <p className="text-xs text-content-secondary line-clamp-1">
                        <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {s.areas.map((area) => pickLanguage(area, isBangla)).join(' • ')}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center space-x-3 pt-5 mt-4 border-t border-stroke-subtle">
                    <Button
                      variant="primary"
                      className="flex-1"
                      onClick={() => setSelectedSitterForBooking(s)}
                    >
                      {t('sitting:sitterCard.bookBtn')}
                    </Button>
                    <a
                      href={`tel:${s.phone}`}
                      className="px-4 py-2 border border-stroke-medium rounded-xl text-xs font-semibold text-content-primary hover:bg-app-elevated transition-colors flex items-center space-x-1"
                    >
                      <span><Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                      <span>{t('sitting:sitterCard.callBtn')}</span>
                    </a>
                  </div>
                </Card>
              ))}
            </div>
          )}
          </LoadGate>
        </>
      )}

      {/* Book Sitter Modal */}
      {selectedSitterForBooking && (
        <BookSittingModal
          sitter={selectedSitterForBooking}
          isOpen={true}
          onClose={() => setSelectedSitterForBooking(null)}
          onSuccess={handleBookingSuccess}
        />
      )}
    </div>
  );
}
