'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Modal, Button, Input, Mail } from '@pranora/ui';
import type { LostFoundBoardItem } from '@pranora/api';
import { SubmitLostFoundSightingSchema } from '@pranora/validation';

const SightingFormSchema = SubmitLostFoundSightingSchema.omit({ report_id: true });

interface ReportSightingModalProps {
  item: LostFoundBoardItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmitSighting: (params: {
    reportId: string;
    message: string;
    locationText?: string;
    contactPhone?: string;
  }) => Promise<{ success: boolean; error?: string }>;
}

export function ReportSightingModal({
  item,
  isOpen,
  onClose,
  onSubmitSighting,
}: ReportSightingModalProps) {
  const { t, isBangla } = useLocale();

  const [message, setMessage] = useState('');
  const [locationText, setLocationText] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  if (!item) return null;

  const handleResetAndClose = () => {
    setMessage('');
    setLocationText('');
    setContactPhone('');
    setError(null);
    setIsSuccess(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const checked = SightingFormSchema.safeParse({
      message: message.trim(),
      location_text: locationText.trim() || undefined,
      contact_phone: contactPhone.trim() || undefined,
    });
    if (!checked.success) {
      setError(t(checked.error.errors[0]!.message));
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await onSubmitSighting({
        reportId: item.id,
        message: checked.data.message,
        locationText: checked.data.location_text,
        contactPhone: checked.data.contact_phone,
      });

      if (res.success) {
        setIsSuccess(true);
      } else {
        setError(res.error || t('common:load.actionFailed'));
      }
    } catch (err) {
      console.error('Sighting report failed', err);
      setError(t('common:load.actionFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleResetAndClose}
      title={isBangla ? 'আমি দেখেছি — সন্ধান বার্তা পাঠান' : "I've Seen It — Sighting Report"}
    >
      {isSuccess ? (
        <div className="py-6 text-center space-y-4 max-w-md mx-auto">
          <Mail className="mx-auto h-10 w-10 text-accent" aria-hidden="true" />
          <h3 className="text-base font-bold text-content-primary">
            {isBangla ? 'সন্ধান বার্তা সফলভাবে পাঠানো হয়েছে!' : 'Sighting Sent to Pet Reporter!'}
          </h3>
          <p className="text-sm text-content-secondary leading-relaxed">
            {isBangla
              ? 'প্রাণীর মূল রিপোর্টকারীকে একটি ইন-অ্যাপ নোটিফিকেশন পাঠানো হয়েছে। আপনার তথ্যের প্রেক্ষিতে মালিক সিদ্ধান্ত নেবেন যে তিনি তার যোগাযোগ নম্বর শেয়ার করবেন কিনা।'
              : "The pet's original reporter has received an in-app notification. They will decide whether to share their phone number based on your report."}
          </p>
          <div className="pt-3">
            <Button variant="primary" onClick={handleResetAndClose}>
              {isBangla ? 'সম্পন্ন' : 'Done'}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
          {/* Target animal context */}
          <div className="p-3 rounded-xl bg-app-elevated border border-stroke-subtle text-sm space-y-1">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-sm font-bold ${
                item.kind === 'lost' ? 'bg-danger-soft text-danger' : 'bg-app-tinted text-accent'
              }`}>
                {item.kind === 'lost'
                  ? isBangla ? 'হারানো প্রাণী' : 'Lost'
                  : isBangla ? 'পাওয়া গেছে' : 'Found'}
              </span>
              <span className="font-semibold text-content-primary">
                {t(`pets:species.${item.species}`)}
              </span>
            </div>
            {item.area_text && (
              <p className="text-content-secondary">
                {item.area_text} ({isBangla ? '~১ কিমি এলাকা' : '~1 km area'})
              </p>
            )}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-danger-soft border border-danger-line text-danger text-sm">
              {error}
            </div>
          )}

          {/* Sighting message */}
          <div>
            <label htmlFor="report-sighting-modal-1" className="block text-sm font-semibold text-content-primary mb-1">
              {isBangla ? 'আপনি কোথায় ও কখন প্রাণীটিকে দেখেছেন?' : 'Where & when did you see this animal?'} *
            </label>
            <textarea id="report-sighting-modal-1"
              required
              maxLength={1000}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                isBangla
                  ? 'যেমন: আজ সকালে ডিওএইচএস ৪ নম্বর রোডের মোড়ে একটি লাল কলার পরা কুকুরটি দেখেছি...'
                  : 'e.g. Saw this dog near Mirpur DOHS road 4 this morning around 9 AM...'
              }
              className="w-full text-base p-3 rounded-xl border border-stroke-medium bg-app-card text-content-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          {/* Specific Location Landmark */}
          <div>
            <label htmlFor="report-sighting-modal-2" className="block text-sm font-semibold text-content-primary mb-1">
              {isBangla ? 'নির্দিষ্ট ল্যান্ডমার্ক / অবস্থান' : 'Specific Landmark / Location'}
            </label>
            <Input id="report-sighting-modal-2"
              maxLength={200}
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder={
                isBangla
                  ? 'যেমন: মসজিদ সংলগ্ন চায়ের দোকানের পাশে'
                  : 'e.g. Next to the grocery store on road 4'
              }
            />
          </div>

          {/* Contact Phone (Optional) */}
          <div>
            <label htmlFor="report-sighting-modal-3" className="block text-sm font-semibold text-content-primary mb-1">
              {isBangla ? 'আপনার যোগাযোগের ফোন নম্বর (ঐচ্ছিক)' : 'Your Contact Phone (Optional)'}
            </label>
            <Input id="report-sighting-modal-3"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+88017XXXXXXXX"
            />
          </div>

          {/* Privacy Note */}
          <div className="p-3 rounded-xl bg-app-elevated border border-stroke-medium text-sm text-content-primary leading-normal">
            {isBangla
              ? 'নিরাপত্তা নিশ্চিত করতে জনসমক্ষে কোনো ফোন নম্বর প্রদর্শিত হয় না। আপনার পাঠানো বার্তা সরাসরি মূল উদ্ধারকারী/মালিকের নিকট পৌঁছাবে।'
              : 'For safety, phone numbers are never shown publicly. Your message goes through the in-app notification system.'}
          </div>

          {/* Action buttons */}
          <div className="pt-2 border-t border-stroke-subtle flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={handleResetAndClose}>
              {isBangla ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? isBangla ? 'পাঠানো হচ্ছে...' : 'Sending...'
                : isBangla ? 'সন্ধান বার্তা পাঠান' : "Send Sighting"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
