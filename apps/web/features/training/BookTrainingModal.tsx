'use client';

import React, { useState } from 'react';
import { useLocale, formatCurrency } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import {
  TrainerProfile,
  TrainingPackage,
  TrainingPackageType,
  TrainingBookingMode,
  TrainingFormat,
  TrainingPaymentMethod,
  createTrainingBooking,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';

interface BookTrainingModalProps {
  trainer: TrainerProfile;
  packages: TrainingPackage[];
  onClose: () => void;
  onSuccess: () => void;
}

const PAYMENT_OPTIONS: Array<{
  id: TrainingPaymentMethod;
  labelEn: string;
  labelBn: string;
  badge: string;
}> = [
  { id: 'bkash', labelEn: 'bKash', labelBn: 'বিকাশ', badge: 'SSLCommerz' },
  { id: 'nagad', labelEn: 'Nagad', labelBn: 'নগদ', badge: 'SSLCommerz' },
  { id: 'rocket', labelEn: 'Rocket', labelBn: 'রকেট', badge: 'SSLCommerz' },
  { id: 'card', labelEn: 'Card (Visa/MC)', labelBn: 'কার্ড (Visa/MC)', badge: 'SSLCommerz' },
  { id: 'cash', labelEn: 'Cash on Session', labelBn: 'সেশনে ক্যাশ', badge: 'Cash' },
];

export function BookTrainingModal({
  trainer,
  packages,
  onClose,
  onSuccess,
}: BookTrainingModalProps) {
  const { t, isBangla } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  // Online payment is not connected for training yet
  const paymentOptions = isLive ? PAYMENT_OPTIONS.filter((o) => o.id === 'cash') : PAYMENT_OPTIONS;

  const [packageType, setPackageType] = useState<TrainingPackageType>(
    trainer.specialties[0] ?? 'obedience'
  );
  const [bookingMode, setBookingMode] = useState<TrainingBookingMode>('package');
  const [trainingFormat, setTrainingFormat] = useState<TrainingFormat>('home_visit');
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0]!;
  const [startDate, setStartDate] = useState<string>(tomorrow);
  const [preferredTime, setPreferredTime] = useState<string>('04:00 PM');
  const [address, setAddress] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<TrainingPaymentMethod>('cash');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedPkg = packages.find((p) => p.slug === packageType);
  const totalPrice =
    bookingMode === 'single_session' ? trainer.session_rate : trainer.package_rate;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsSignIn) {
      setError(t('common:signInNotice.message'));
      return;
    }
    if (address.trim().length < 5) {
      setError(
        isBangla
          ? 'অনুগ্রহ করে বিস্তারিত ঠিকানা লিখুন (কমপক্ষে ৫ অক্ষর)।'
          : 'Please enter a detailed address (at least 5 characters).'
      );
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const res = await createTrainingBooking(isLive ? supabase : null, {
        trainer_id: trainer.id,
        package_type: packageType,
        booking_mode: bookingMode,
        training_format: trainingFormat,
        start_date: startDate,
        preferred_time: preferredTime,
        payment_method: paymentMethod,
        address: address.trim(),
        pet_behavior_notes: notes.trim() || undefined,
      });

      if (res.error || !res.booking) {
        setError(t('common:load.actionFailed'));
        return;
      }

      onSuccess();
      onClose();
    } catch {
      setError(isBangla ? 'একটি ত্রুটি ঘটেছে।' : 'An unexpected error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-lg bg-app-card rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-stroke-subtle pb-4 mb-5">
          <div>
            <h2 className="text-xl font-bold text-content-primary">
              🎓 {isBangla ? 'পেট ট্রেনিং বুকিং' : 'Book Pet Training'}
            </h2>
            <p className="text-xs text-content-secondary mt-0.5">
              {isBangla ? 'নির্বাচিত ট্রেইনার:' : 'Trainer:'}{' '}
              <span className="font-semibold text-accent">
                {isBangla ? trainer.full_name_bn : trainer.full_name_en}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-content-secondary hover:text-content-primary text-xl font-bold px-2"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Package Type */}
          <div>
            <label htmlFor="book-training-modal-1" className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
              {isBangla ? 'ট্রেনিং প্রোগ্রাম' : 'Training Program'}
            </label>
            <select id="book-training-modal-1"
              value={packageType}
              onChange={(e) => setPackageType(e.target.value as TrainingPackageType)}
              className="w-full rounded-xl border border-stroke-subtle px-3 py-2.5 text-sm bg-app-card focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            >
              {packages.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {isBangla ? p.title_bn : p.title_en} ({p.sessions_count}{' '}
                  {isBangla ? 'সেশন' : 'sessions'})
                </option>
              ))}
            </select>
            {selectedPkg && (
              <p className="text-xs text-content-secondary mt-1">
                {isBangla ? selectedPkg.description_bn : selectedPkg.description_en}
              </p>
            )}
          </div>

          {/* Booking Mode & Format */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
                {isBangla ? 'বুকিংয়ের ধরন' : 'Booking Mode'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBookingMode('package')}
                  className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all ${
                    bookingMode === 'package'
                      ? 'bg-app-tinted border-stroke-active text-accent'
                      : 'border-stroke-subtle text-content-secondary hover:bg-app-elevated'
                  }`}
                >
                  {isBangla ? 'পূর্ণ প্যাকেজ' : 'Full Package'}
                </button>
                <button
                  type="button"
                  onClick={() => setBookingMode('single_session')}
                  className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all ${
                    bookingMode === 'single_session'
                      ? 'bg-app-tinted border-stroke-active text-accent'
                      : 'border-stroke-subtle text-content-secondary hover:bg-app-elevated'
                  }`}
                >
                  {isBangla ? 'একক সেশন' : '1 Session'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
                {isBangla ? 'ট্রেনিংয়ের স্থান' : 'Location Format'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTrainingFormat('home_visit')}
                  className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all ${
                    trainingFormat === 'home_visit'
                      ? 'bg-app-tinted border-stroke-active text-accent'
                      : 'border-stroke-subtle text-content-secondary hover:bg-app-elevated'
                  }`}
                >
                  🏡 {isBangla ? 'বাসায়' : 'Home Visit'}
                </button>
                <button
                  type="button"
                  onClick={() => setTrainingFormat('center')}
                  className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all ${
                    trainingFormat === 'center'
                      ? 'bg-app-tinted border-stroke-active text-accent'
                      : 'border-stroke-subtle text-content-secondary hover:bg-app-elevated'
                  }`}
                >
                  🏫 {isBangla ? 'সেন্টারে' : 'Center'}
                </button>
              </div>
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="book-training-modal-2" className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
                {isBangla ? 'শুরুর তারিখ' : 'Start Date'}
              </label>
              <input id="book-training-modal-2"
                type="date"
                value={startDate}
                min={tomorrow}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full rounded-xl border border-stroke-subtle px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              />
            </div>
            <div>
              <label htmlFor="book-training-modal-3" className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
                {isBangla ? 'পছন্দের সময়' : 'Preferred Time'}
              </label>
              <select id="book-training-modal-3"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="w-full rounded-xl border border-stroke-subtle px-3 py-2 text-sm bg-app-card focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              >
                <option value="09:00 AM">09:00 AM</option>
                <option value="11:00 AM">11:00 AM</option>
                <option value="04:00 PM">04:00 PM</option>
                <option value="05:30 PM">05:30 PM</option>
              </select>
            </div>
          </div>

          {/* Address */}
          <div>
            <label htmlFor="book-training-modal-4" className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
              {isBangla ? 'বিস্তারিত ঠিকানা' : 'Address'}
            </label>
            <input id="book-training-modal-4"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={isBangla ? 'বাড়ি/ফ্ল্যাট, রোড, এলাকা...' : 'House/Flat, Road, Area...'}
              required
              className="w-full rounded-xl border border-stroke-subtle px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            />
          </div>

          {/* Pet Behavior Notes */}
          <div>
            <label htmlFor="book-training-modal-5" className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
              {isBangla ? 'পোষা প্রাণীর আচরণ ও লক্ষ্য' : 'Pet Behavior & Goals'}
            </label>
            <textarea id="book-training-modal-5"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isBangla
                  ? 'যেমন: লিশ ধরে টানে, অপরিচিত দেখলে ঘেউ ঘেউ করে...'
                  : 'e.g. Pulls on leash, barks at strangers, 6-month puppy...'
              }
              className="w-full rounded-xl border border-stroke-subtle px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            />
          </div>

          {/* Payment Method */}
          <div>
            <label className="block text-xs font-bold text-content-primary uppercase tracking-wide mb-1.5">
              {isBangla ? 'পেমেন্ট পদ্ধতি (SSLCommerz / ক্যাশ)' : 'Payment Method'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {paymentOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentMethod(opt.id)}
                  className={`p-2 rounded-xl border text-left transition-all ${
                    paymentMethod === opt.id
                      ? 'bg-app-tinted border-stroke-active text-accent ring-1 ring-stroke-focus'
                      : 'border-stroke-subtle text-content-primary hover:bg-app-elevated'
                  }`}
                >
                  <div className="text-xs font-bold">
                    {isBangla ? opt.labelBn : opt.labelEn}
                  </div>
                  <div className="text-[10px] text-content-secondary">{opt.badge}</div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-danger-soft border border-danger-line px-3 py-2 text-xs font-medium text-danger">
              {error}
            </div>
          )}

          {/* Price Summary & Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-stroke-subtle">
            <div>
              <div className="text-xs text-content-secondary">
                {isBangla ? 'মোট ফি' : 'Total Fee'}
              </div>
              <div className="text-xl font-black text-accent">
                {formatCurrency(totalPrice, isBangla ? 'bn' : 'en')}
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <Button variant="ghost" onClick={onClose} type="button">
                {isBangla ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? isBangla
                    ? 'সাবমিট হচ্ছে...'
                    : 'Submitting...'
                  : isBangla
                  ? 'বুকিং নিশ্চিত করুন'
                  : 'Confirm Booking'}
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
