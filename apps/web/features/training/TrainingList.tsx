'use client';

import React, { useState } from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Card, Button, Check, GraduationCap, ClipboardList, Star, Phone } from '@pranora/ui';
import {
  TrainerProfile,
  TrainingPackage,
  TrainingBooking,
  TrainingPackageType,
  listTrainers,
  listTrainingPackages,
  listMyTrainingBookings,
  cancelTrainingBooking,
  getDistrictLabel,
} from '@pranora/api';
import { BookTrainingModal } from './BookTrainingModal';
import { useSession } from '../../hooks/useSession';
import { WorkerJobsLink } from '../sitting/WorkerJobsLink';
import { useLiveData } from '../../hooks/useLiveData';
import { LoadGate } from '../../components/LoadGate';
import { pickLanguage } from '../../lib/bilingual';

const SPECIALTY_FILTERS: Array<{ id: TrainingPackageType | 'all'; labelEn: string; labelBn: string }> = [
  { id: 'all', labelEn: 'All Programs', labelBn: 'সব প্রোগ্রাম' },
  { id: 'obedience', labelEn: 'Basic Obedience', labelBn: 'বেসিক ওবিডিয়েন্স' },
  { id: 'puppy_socialization', labelEn: 'Puppy Socialization', labelBn: 'পাপি সোশ্যালাইজেশন' },
  { id: 'behavior_correction', labelEn: 'Behavior Correction', labelBn: 'বিহেভিয়ার কারেকশন' },
  { id: 'agility', labelEn: 'Agility & Advanced', labelBn: 'অ্যাজিলিটি ও অ্যাডভান্সড' },
];

const AREA_FILTERS = [
  { id: 'all', labelEn: 'All Areas', labelBn: 'সব এলাকা' },
  { id: 'Dhanmondi', labelEn: 'Dhanmondi', labelBn: 'ধানমন্ডি' },
  { id: 'Gulshan', labelEn: 'Gulshan', labelBn: 'গুলশান' },
  { id: 'Uttara', labelEn: 'Uttara', labelBn: 'উত্তরা' },
  { id: 'Chattogram', labelEn: 'Chattogram', labelBn: 'চট্টগ্রাম' },
];

export function TrainingList() {
  const { t, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const locale = isBangla ? 'bn' : 'en';

  const [activeTab, setActiveTab] = useState<'trainers' | 'myBookings'>('trainers');
  const [selectedSpecialty, setSelectedSpecialty] = useState<TrainingPackageType | 'all'>('all');
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTrainerForBooking, setSelectedTrainerForBooking] = useState<TrainerProfile | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const filters = {
    specialty: selectedSpecialty === 'all' ? undefined : selectedSpecialty,
    area: selectedArea === 'all' ? undefined : selectedArea,
    search: searchQuery.trim() || undefined,
  };
  const [packages] = useLiveData<TrainingPackage[]>(listTrainingPackages, {
    empty: [],
    sample: () => listTrainingPackages(null),
    requireAuth: false,
  });
  const [trainers, , trainersState] = useLiveData<TrainerProfile[]>(
    (client) => listTrainers(client, filters),
    {
      empty: [],
      sample: () => listTrainers(null, filters),
      deps: [selectedSpecialty, selectedArea, searchQuery],
      requireAuth: false,
    }
  );
  const [bookings, , bookingsState] = useLiveData<TrainingBooking[]>(listMyTrainingBookings, {
    empty: [],
    sample: () => listMyTrainingBookings(null),
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleBookingSuccess = () => {
    showToast(
      isBangla
        ? 'ট্রেনিং বুকিংয়ের অনুরোধ পাঠানো হয়েছে।'
        : 'Training booking request sent.'
    );
    bookingsState.reload();
    setActiveTab('myBookings');
  };

  const handleCancelBooking = async (bookingId: string) => {
    const res = await cancelTrainingBooking(isLive ? supabase : null, bookingId);
    if (!res.success) {
      showToast(t('common:load.actionFailed'));
      return;
    }
    showToast(isBangla ? 'ট্রেনিং বুকিং বাতিল করা হয়েছে' : 'Training booking cancelled');
    bookingsState.reload();
  };

  const getSpecialtyLabel = (slug: string) => {
    const match = SPECIALTY_FILTERS.find((s) => s.id === slug);
    return match ? (isBangla ? match.labelBn : match.labelEn) : slug;
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      pending: 'bg-warning-soft text-warning border-warning-line',
      confirmed: 'bg-app-tinted text-accent border-stroke-medium',
      in_progress: 'bg-app-elevated text-content-primary border-stroke-medium',
      completed: 'bg-app-elevated text-content-primary border-stroke-subtle',
      cancelled: 'bg-danger-soft text-danger border-danger-line',
    };
    const labels: Record<string, { en: string; bn: string }> = {
      pending: { en: 'Pending', bn: 'অপেক্ষমাণ' },
      confirmed: { en: 'Confirmed', bn: 'নিশ্চিত' },
      in_progress: { en: 'In Progress', bn: 'চলমান' },
      completed: { en: 'Completed', bn: 'সম্পন্ন' },
      cancelled: { en: 'Cancelled', bn: 'বাতিল' },
    };
    const label = labels[status] ?? { en: status, bn: status };
    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
          colors[status] ?? 'bg-app-elevated text-content-primary'
        }`}
      >
        {isBangla ? label.bn : label.en}
      </span>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-green-600 text-white px-5 py-3 rounded-xl shadow-xl flex items-center space-x-2">
          <span><Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="text-center max-w-2xl mx-auto mb-8">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-app-tinted border border-stroke-medium text-accent text-xs font-semibold mb-3">
          <span><GraduationCap className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <span>{isBangla ? 'সার্টিফায়েড পেট ট্রেইনার' : 'Certified Pet Trainers'}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-content-primary tracking-tight mb-2">
          {isBangla ? 'পেট ট্রেনিং ও আচরণ পরিচর্যা' : 'Pet Training & Behavior'}
        </h1>
        <p className="text-content-secondary text-sm sm:text-base">
          {isBangla
            ? 'ওবিডিয়েন্স, পাপি সোশ্যালাইজেশন ও বিহেভিয়ার কারেকশনের জন্য সার্টিফায়েড ট্রেইনার'
            : 'Certified positive-reinforcement trainers for obedience, puppy socialization & behavior care'}
        </p>

        {/* Tab switch */}
        <div className="flex justify-center mt-6">
          <div className="bg-app-elevated p-1 rounded-xl inline-flex">
            <button
              onClick={() => setActiveTab('trainers')}
              className={`px-5 py-2 text-sm font-bold rounded-lg transition-all ${
                activeTab === 'trainers'
                  ? 'bg-app-card text-accent shadow-sm'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              <GraduationCap className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'ট্রেইনার ও প্রোগ্রাম' : 'Trainers & Programs'}
            </button>
            <button
              onClick={() => setActiveTab('myBookings')}
              className={`px-5 py-2 text-sm font-bold rounded-lg transition-all ${
                activeTab === 'myBookings'
                  ? 'bg-app-card text-accent shadow-sm'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              <ClipboardList className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? `আমার ট্রেনিং (${formatNumber(bookings.length, 'bn')})` : `My Training (${bookings.length})`}
            </button>
          </div>
        </div>
        <WorkerJobsLink />
      </div>

      {activeTab === 'trainers' ? (
        <>
          {/* Training Packages Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {packages.map((pkg) => (
              <button
                key={pkg.slug}
                onClick={() =>
                  setSelectedSpecialty(selectedSpecialty === pkg.slug ? 'all' : pkg.slug)
                }
                className={`text-left p-4 rounded-2xl border transition-all ${
                  selectedSpecialty === pkg.slug
                    ? 'bg-app-tinted border-stroke-active shadow-md'
                    : 'bg-app-card border-stroke-subtle hover:border-stroke-medium'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-accent bg-app-tinted px-2 py-0.5 rounded-full">
                    {formatNumber(pkg.sessions_count, locale)} {isBangla ? 'সেশন' : 'sessions'}
                  </span>
                  <span className="text-sm font-black text-content-primary">
                    {formatCurrency(pkg.base_price, locale)}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-content-primary mb-1">
                  {isBangla ? pkg.title_bn : pkg.title_en}
                </h3>
                <p className="text-xs text-content-secondary line-clamp-2">
                  {isBangla ? pkg.description_bn : pkg.description_en}
                </p>
              </button>
            ))}
          </div>

          {/* Search & Filters */}
          <Card className="p-4 mb-6 bg-app-card border border-stroke-subtle rounded-2xl shadow-sm">
            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isBangla ? 'এলাকা বা ট্রেইনারের নাম দিয়ে খুঁজুন...' : 'Search trainers by area or name...'
                }
                aria-label={
                  isBangla ? 'এলাকা বা ট্রেইনারের নাম দিয়ে খুঁজুন...' : 'Search trainers by area or name...'
                }
                className="flex-1 rounded-xl border border-stroke-subtle px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              />
              <select aria-label={isBangla ? 'প্রশিক্ষণের ধরন' : 'Training type'}
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value as TrainingPackageType | 'all')}
                className="rounded-xl border border-stroke-subtle px-3 py-2.5 text-sm bg-app-card focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              >
                {SPECIALTY_FILTERS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {isBangla ? s.labelBn : s.labelEn}
                  </option>
                ))}
              </select>
              <select aria-label={isBangla ? 'এলাকা' : 'Area'}
                value={selectedArea}
                onChange={(e) => setSelectedArea(e.target.value)}
                className="rounded-xl border border-stroke-subtle px-3 py-2.5 text-sm bg-app-card focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              >
                {AREA_FILTERS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isBangla ? a.labelBn : a.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {/* Trainer Cards */}
          <LoadGate state={trainersState}>
          {trainers.length === 0 ? (
            <Card className="p-10 text-center text-content-secondary bg-app-card rounded-2xl">
              {isBangla
                ? 'আপনার ফিল্টার অনুযায়ী কোনো ট্রেইনার পাওয়া যায়নি।'
                : 'No trainers found matching your filters.'}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {trainers.map((trainer) => (
                <Card
                  key={trainer.id}
                  className="p-5 bg-app-card border border-stroke-subtle rounded-2xl shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 mb-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          <h3 className="text-lg font-bold text-content-primary">
                            {isBangla ? trainer.full_name_bn : trainer.full_name_en}
                          </h3>
                          {trainer.is_verified && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-app-tinted text-accent border border-stroke-medium">
                              <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'সার্টিফায়েড' : 'Certified'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-content-secondary mt-1 flex flex-wrap items-center gap-x-3">
                          <span><Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {formatNumber(trainer.rating, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ({formatNumber(trainer.review_count, locale)})</span>
                          <span>•</span>
                          <span>
                            {formatNumber(trainer.experience_years, locale)} {isBangla ? 'বছরের অভিজ্ঞতা' : 'yrs exp'}
                          </span>
                          <span>•</span>
                          <span>{getDistrictLabel(trainer.district, locale)}</span>
                        </div>
                      </div>
                      <div className="shrink-0 sm:text-right">
                        <div className="text-base font-black text-accent">
                          {formatCurrency(trainer.package_rate, locale)}
                        </div>
                        <div className="text-[11px] text-content-secondary">
                          {isBangla ? 'প্যাকেজ' : 'package'} · {formatCurrency(trainer.session_rate, locale)}/
                          {isBangla ? 'সেশন' : 'session'}
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-content-secondary mb-4">
                      {isBangla ? trainer.bio_bn : trainer.bio_en}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {trainer.specialties.map((spec) => (
                        <span
                          key={spec}
                          className="px-2.5 py-0.5 rounded-full bg-app-tinted text-accent text-xs font-semibold"
                        >
                          {getSpecialtyLabel(spec)}
                        </span>
                      ))}
                    </div>

                    <div className="text-xs text-content-secondary mb-4">
                      <span className="font-semibold text-content-primary">
                        {isBangla ? 'সেবার এলাকা: ' : 'Areas: '}
                      </span>
                      {trainer.areas.map((area) => pickLanguage(area, isBangla)).join(', ')}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-stroke-subtle">
                    <a
                      href={`tel:${trainer.phone.replace(/\s+/g, '')}`}
                      className="text-xs font-bold text-accent hover:underline"
                    >
                      <Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {trainer.phone}
                    </a>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setSelectedTrainerForBooking(trainer)}
                    >
                      {isBangla ? 'ট্রেনিং বুক করুন' : 'Book Training'}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
          </LoadGate>
        </>
      ) : (
        <LoadGate state={bookingsState}>
        <div className="space-y-4">
          {bookings.length === 0 ? (
            <Card className="p-10 text-center text-content-secondary bg-app-card rounded-2xl">
              {isBangla ? 'আপনার এখনো কোনো ট্রেনিং বুকিং নেই' : 'You have no training bookings yet'}
            </Card>
          ) : (
            bookings.map((booking) => (
              <Card
                key={booking.id}
                className="p-5 bg-app-card border border-stroke-subtle rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-content-primary">
                      {getSpecialtyLabel(booking.package_type)}
                    </span>
                    {getStatusBadge(booking.status)}
                  </div>
                  <div className="text-xs text-content-secondary">
                    {isBangla ? 'ট্রেইনার: ' : 'Trainer: '}
                    <span className="font-semibold">
                      {booking.trainer
                        ? isBangla
                          ? booking.trainer.full_name_bn
                          : booking.trainer.full_name_en
                        : booking.trainer_id}
                    </span>
                    {' · '}
                    {booking.start_date} ({booking.preferred_time})
                  </div>
                  <div className="text-xs text-content-secondary">
                    {isBangla ? 'সেশন: ' : 'Sessions: '}
                    {formatNumber(booking.sessions_completed, locale)}/{formatNumber(booking.sessions_total, locale)} ·{' '}
                    {booking.training_format === 'home_visit'
                      ? isBangla
                        ? 'হোম ভিজিট'
                        : 'Home Visit'
                      : isBangla
                      ? 'ট্রেনিং সেন্টার'
                      : 'Training Center'}{' '}
                    · {booking.address}
                  </div>
                </div>

                <div className="flex items-center space-x-4 shrink-0">
                  <div className="text-right">
                    <div className="text-base font-black text-accent">
                      {formatCurrency(booking.total_price, locale)}
                    </div>
                    <div className="text-[11px] uppercase font-bold text-content-secondary">
                      {booking.payment_method} · {booking.payment_status}
                    </div>
                  </div>
                  {(booking.status === 'pending' || booking.status === 'confirmed') && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCancelBooking(booking.id)}
                    >
                      {isBangla ? 'বাতিল করুন' : 'Cancel'}
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
        </LoadGate>
      )}

      {selectedTrainerForBooking && (
        <BookTrainingModal
          trainer={selectedTrainerForBooking}
          packages={packages}
          onClose={() => setSelectedTrainerForBooking(null)}
          onSuccess={handleBookingSuccess}
        />
      )}
    </div>
  );
}
