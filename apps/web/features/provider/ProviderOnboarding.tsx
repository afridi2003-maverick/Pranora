'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Input, Textarea, ProgressBar, Check, Clock } from '@pranora/ui';
import { listSellableServices, registerProvider, type ServiceOption } from '@pranora/api';
import {
  bdPhoneRegex,
  normalizeBdPhoneInput,
  type ProviderOnboardingInput,
  type ProviderType,
} from '@pranora/validation';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { getCurrentCoords } from '../../lib/geolocation';

const PROVIDER_TYPES: { id: ProviderType; labelEn: string; labelBn: string }[] = [
  { id: 'vet_clinic', labelEn: 'Veterinary Clinic', labelBn: 'ভেটেরিনারি ক্লিনিক' },
  { id: 'pet_hospital', labelEn: 'Pet Hospital', labelBn: 'পেট হসপিটাল' },
  { id: 'govt_vet_hospital', labelEn: 'Government Vet Hospital', labelBn: 'সরকারি ভেট হাসপাতাল' },
  { id: 'freelance_vet', labelEn: 'Independent Vet Doctor', labelBn: 'স্বাধীন পশু চিকিৎসক' },
  { id: 'groomer', labelEn: 'Pet Grooming Salon', labelBn: 'পেট গ্রুমিং সেলুন' },
  { id: 'boarding', labelEn: 'Pet Boarding & Daycare', labelBn: 'পেট বোর্ডিং' },
  { id: 'pet_shop', labelEn: 'Pet Shop', labelBn: 'পেট শপ' },
];

const SPECIES_OPTIONS = [
  { id: 'dog', labelEn: 'Dogs', labelBn: 'কুকুর' },
  { id: 'cat', labelEn: 'Cats', labelBn: 'বিড়াল' },
  { id: 'bird', labelEn: 'Birds', labelBn: 'পাখি' },
  { id: 'rabbit', labelEn: 'Rabbits', labelBn: 'খরগোশ' },
  { id: 'cow', labelEn: 'Cows / Cattle', labelBn: 'গরু' },
  { id: 'goat', labelEn: 'Goats', labelBn: 'ছাগল' },
  { id: 'other', labelEn: 'Other', labelBn: 'অন্যান্য' },
] as const;

const WEEKDAYS = [
  { day: 6, labelEn: 'Saturday', labelBn: 'শনিবার' },
  { day: 0, labelEn: 'Sunday', labelBn: 'রবিবার' },
  { day: 1, labelEn: 'Monday', labelBn: 'সোমবার' },
  { day: 2, labelEn: 'Tuesday', labelBn: 'মঙ্গলবার' },
  { day: 3, labelEn: 'Wednesday', labelBn: 'বুধবার' },
  { day: 4, labelEn: 'Thursday', labelBn: 'বৃহস্পতিবার' },
  { day: 5, labelEn: 'Friday', labelBn: 'শুক্রবার' },
];

const SAMPLE_SERVICES: ServiceOption[] = [
  { id: 3, name_en: 'Clinic Visit', name_bn: 'ক্লিনিক ভিজিট' },
  { id: 5, name_en: 'Vaccination at Clinic', name_bn: 'ক্লিনিকে টিকা' },
];

export function ProviderOnboarding() {
  const router = useRouter();
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Step 1: Info
  const [type, setType] = useState<ProviderType>('vet_clinic');
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [tradeLicenseNo, setTradeLicenseNo] = useState('');
  const [website, setWebsite] = useState('');

  // Step 2: Location
  const [address, setAddress] = useState('');
  const [addressBn, setAddressBn] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [is24h, setIs24h] = useState(false);
  const [hasEmergency, setHasEmergency] = useState(false);
  const [offersHomeVisit, setOffersHomeVisit] = useState(false);
  const [cancelCutoffHours, setCancelCutoffHours] = useState(2);
  const [speciesTreated, setSpeciesTreated] = useState<string[]>(['dog', 'cat']);

  // Step 3: Hours
  const [hours, setHours] = useState(
    WEEKDAYS.map((w) => ({
      weekday: w.day,
      openTime: '09:00',
      closeTime: '20:00',
      isClosed: w.day === 5, // Friday closed by default
    }))
  );

  // Step 4: Services
  const [catalogue] = useLiveData<ServiceOption[]>((client) => listSellableServices(client), {
    empty: [],
    sample: SAMPLE_SERVICES,
  });
  const [services, setServices] = useState<ProviderOnboardingInput['services']>([]);
  const [newServiceId, setNewServiceId] = useState('');
  const [newServicePrice, setNewServicePrice] = useState('');

  // Step 5: Documents
  const [docUrl, setDocUrl] = useState('');
  const [documents, setDocuments] = useState<string[]>([]);

  const toggleSpecies = (id: string) => {
    if (speciesTreated.includes(id)) {
      if (speciesTreated.length > 1) {
        setSpeciesTreated(speciesTreated.filter((s) => s !== id));
      }
    } else {
      setSpeciesTreated([...speciesTreated, id]);
    }
  };

  const handleAddService = () => {
    const service = catalogue.find((s) => String(s.id) === newServiceId);
    const price = Number(newServicePrice);
    if (!service || !newServicePrice.trim() || !(price >= 0)) return;
    setServices([
      ...services.filter((s) => s.serviceId !== service.id),
      {
        serviceId: service.id,
        serviceName: isBangla ? service.name_bn : service.name_en,
        price,
        durationMinutes: 20,
      },
    ]);
    setNewServiceId('');
  };

  const handleUseMyLocation = async () => {
    const coords = await getCurrentCoords();
    if (!coords) {
      setErrorMessage(t('provider:onboarding.locationUnavailable'));
      return;
    }
    setErrorMessage(null);
    setLatitude(coords.lat.toFixed(6));
    setLongitude(coords.lng.toFixed(6));
  };

  const handleAddDoc = () => {
    if (docUrl.trim()) {
      setDocuments([...documents, docUrl.trim()]);
      setDocUrl('');
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setErrorMessage(null);

    const payload: ProviderOnboardingInput = {
      type,
      name: name.trim(),
      nameBn: nameBn.trim() || undefined,
      phone: normalizeBdPhoneInput(phone),
      email: email.trim() || undefined,
      tradeLicenseNo: tradeLicenseNo.trim() || undefined,
      website: website.trim() || undefined,
      address: address.trim(),
      addressBn: addressBn.trim() || undefined,
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      is24h,
      hasEmergency,
      offersHomeVisit,
      cancelCutoffHours: Number(cancelCutoffHours) || 2,
      speciesTreated: speciesTreated as any,
      hours: hours.map((h) => ({
        weekday: h.weekday,
        openTime: h.openTime,
        closeTime: h.closeTime,
        isClosed: h.isClosed,
      })),
      services,
      documents,
    };

    try {
      if (needsSignIn) {
        setErrorMessage(t('common:signInNotice.message'));
        return;
      }
      if (isLive) {
        await registerProvider(supabase, payload);
      }
      setSubmitted(true);
    } catch {
      setErrorMessage(t('common:load.actionFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <Card className="p-8 text-center space-y-6">
          <div className="w-16 h-16 bg-app-tinted text-accent rounded-full flex items-center justify-center mx-auto text-3xl font-bold">
            <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-bold text-content-primary">
            {isBangla ? 'প্রতিষ্ঠান সফলভাবে নিবন্ধিত হয়েছে!' : 'Provider Registered Successfully!'}
          </h2>
          <p className="text-content-secondary leading-relaxed text-sm">
            {isBangla
              ? 'আপনার আবেদনটি সফলভাবে জমা দেওয়া হয়েছে। আমাদের টিম ২৪-৪৮ ঘণ্টার মধ্যে ট্রেড লাইসেন্স ও ডকুমেন্টস যাচাই করবে।'
              : 'Your clinic registration has been submitted. Our team will verify credentials within 24-48 hours.'}
          </p>
          <div className="pt-4 flex justify-center gap-4">
            <Button
              variant="primary"
              onClick={() => router.push(`/${locale}/provider/bookings`)}
            >
              {isBangla ? 'বুকিং ম্যানেজারে যান' : 'Go to Bookings Dashboard'}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const stepProgress = step * 20;
  // Bangladesh lies within these bounds; anything else is a typing mistake.
  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);
  const hasValidCoords = lat > 20 && lat < 27 && lng > 88 && lng < 93;

  return (
    <div className="max-w-3xl mx-auto py-8 px-4 space-y-6">
      {/* Title */}
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-content-primary">
          {isBangla ? 'ক্লিনিক ও ভেটেরিনারি সেবা নিবন্ধন' : 'Register Your Clinic or Practice'}
        </h1>
        <p className="text-sm text-content-secondary">
          {isBangla
            ? 'প্রানোরা পার্টনার নেটওয়ার্কে যুক্ত হয়ে আপনার রোগী ও অ্যাপয়েন্টমেন্ট পরিচালনা করুন।'
            : 'Join the Pranora network to manage patient queues, appointments, and services.'}
        </p>
      </div>

      {/* Progress */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-content-secondary font-medium">
          <span>{isBangla ? `ধাপ ${formatNumber(step, 'bn')} এর ৫` : `Step ${step} of 5`}</span>
          <span>{formatNumber(stepProgress, locale)}%</span>
        </div>
        <ProgressBar value={stepProgress} colorScheme="green" />
      </div>

      {errorMessage && (
        <div className="p-4 bg-danger-soft border border-danger-line rounded-lg text-sm text-danger">
          {errorMessage}
        </div>
      )}

      <Card className="p-6 md:p-8 space-y-6">
        {/* Step 1: Info */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBangla ? '১. প্রতিষ্ঠানের সাধারণ তথ্য' : '1. Business Profile'}
            </h2>

            <div>
              <label htmlFor="provider-onboarding-1" className="text-sm font-medium text-content-primary mb-1 block">
                {isBangla ? 'প্রতিষ্ঠানের ধরণ *' : 'Provider Type *'}
              </label>
              <select id="provider-onboarding-1"
                value={type}
                onChange={(e) => setType(e.target.value as ProviderType)}
                className="w-full text-sm px-3 py-2 border rounded-md bg-app-card text-content-primary"
              >
                {PROVIDER_TYPES.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {isBangla ? pt.labelBn : pt.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label={isBangla ? 'প্রতিষ্ঠানের নাম (ইংরেজি) *' : 'Clinic / Business Name (English) *'}
              placeholder="e.g. Care Pet Clinic & Surgery"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label={isBangla ? 'প্রতিষ্ঠানের নাম (বাংলা)' : 'Clinic Name (Bangla)'}
              placeholder="যেমন: কেয়ার পেট ক্লিনিক"
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
            />
            <Input
              label={isBangla ? 'অফিসিয়াল ফোন নম্বর *' : 'Contact Phone *'}
              placeholder="+8801XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <Input
              label={isBangla ? 'ইমেইল' : 'Email Address'}
              placeholder="contact@carepet.bd"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label={isBangla ? 'ট্রেড লাইসেন্স নম্বর' : 'Trade License Number'}
              placeholder="TRAD/DSCC/012345/2026"
              value={tradeLicenseNo}
              onChange={(e) => setTradeLicenseNo(e.target.value)}
            />
            <Input
              label={isBangla ? 'ওয়েবসাইট লিংক' : 'Website URL'}
              placeholder="https://carepet.bd"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
        )}

        {/* Step 2: Location & Map Pin */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBangla ? '২. ঠিকানা ও ম্যাপ অবস্থান' : '2. Location & Map Pin'}
            </h2>

            <Textarea
              label={isBangla ? 'পূর্ণ ঠিকানা (ইংরেজি) *' : 'Street Address (English) *'}
              placeholder="House 14, Road 7, Sector 3, Uttara, Dhaka"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
            <Textarea
              label={isBangla ? 'ঠিকানা (বাংলা)' : 'Address (Bangla)'}
              placeholder="বাড়ি ১৪, রোড ৭, উত্তরা, ঢাকা"
              value={addressBn}
              onChange={(e) => setAddressBn(e.target.value)}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label={isBangla ? 'অক্ষাংশ' : 'Latitude (GPS)'}
                placeholder="23.8103"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
              <Input
                label={isBangla ? 'দ্রাঘিমাংশ' : 'Longitude (GPS)'}
                placeholder="90.4125"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </div>

            <Button type="button" variant="secondary" onClick={handleUseMyLocation}>
              {t('provider:onboarding.useMyLocation')}
            </Button>

            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="is24h"
                  checked={is24h}
                  onChange={(e) => setIs24h(e.target.checked)}
                  className="w-4 h-4 text-accent rounded"
                />
                <label htmlFor="is24h" className="text-sm text-content-primary">
                  {isBangla ? '২৪ ঘণ্টা খোলা থাকে (24/7 Service)' : '24/7 Clinic Open'}
                </label>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="hasEmergency"
                  checked={hasEmergency}
                  onChange={(e) => setHasEmergency(e.target.checked)}
                  className="w-4 h-4 text-accent rounded"
                />
                <label htmlFor="hasEmergency" className="text-sm text-content-primary">
                  {isBangla ? 'জরুরি চিকিৎসা সেবা প্রস্তুত' : 'Emergency Critical Care Available'}
                </label>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="offersHomeVisit"
                  checked={offersHomeVisit}
                  onChange={(e) => setOffersHomeVisit(e.target.checked)}
                  className="w-4 h-4 text-accent rounded"
                />
                <label htmlFor="offersHomeVisit" className="text-sm text-content-primary">
                  {isBangla ? 'হোম ভিজিট সেবা প্রদান করা হয়' : 'Offers Home Visits'}
                </label>
              </div>
            </div>

            <div className="pt-2">
              <label htmlFor="provider-onboarding-2" className="text-sm font-medium text-content-primary mb-1 block">
                {isBangla ? 'অ্যাপয়েন্টমেন্ট বাতিলের কাট-অফ সময় (ঘণ্টা)' : 'Cancellation Cut-off Window (Hours)'}
              </label>
              <input id="provider-onboarding-2"
                type="number"
                min="0"
                max="48"
                value={cancelCutoffHours}
                onChange={(e) => setCancelCutoffHours(Number(e.target.value))}
                className="w-full text-sm px-3 py-2 border rounded-md"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-content-primary mb-2 block">
                {isBangla ? 'যেসব প্রাণীর চিকিৎসা করা হয় *' : 'Species Treated *'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SPECIES_OPTIONS.map((spec) => {
                  const checked = speciesTreated.includes(spec.id);
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => toggleSpecies(spec.id)}
                      className={`p-2.5 rounded-lg border text-xs text-left transition-colors ${
                        checked
                          ? 'border-stroke-active bg-app-tinted text-accent font-bold'
                          : 'border-stroke-subtle text-content-secondary'
                      }`}
                    >
                      {checked ? <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : ''}{isBangla ? spec.labelBn : spec.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Operating Hours */}
        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBangla ? '৩. সাপ্তাহিক কাজের সময়সূচি' : '3. Operating Hours'}
            </h2>
            <div className="divide-y divide-stroke-subtle">
              {hours.map((h, idx) => {
                const dayLabel = WEEKDAYS.find((w) => w.day === h.weekday);
                return (
                  <div key={h.weekday} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="font-medium text-sm text-content-primary min-w-[100px]">
                      {isBangla ? dayLabel?.labelBn : dayLabel?.labelEn}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-xs text-content-secondary">
                        <input
                          type="checkbox"
                          checked={h.isClosed}
                          onChange={(e) => {
                            setHours((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, isClosed: e.target.checked } : item
                              )
                            );
                          }}
                        />
                        {isBangla ? 'বন্ধ' : 'Closed'}
                      </label>
                      {!h.isClosed && (
                        <div className="flex items-center gap-2">
                          <input aria-label={isBangla ? 'খোলার সময়' : 'Opening time'}
                            type="time"
                            value={h.openTime}
                            onChange={(e) => {
                              setHours((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, openTime: e.target.value } : item
                                )
                              );
                            }}
                            className="text-xs px-2 py-1 border rounded"
                          />
                          <span className="text-xs text-content-secondary">–</span>
                          <input aria-label={isBangla ? 'বন্ধের সময়' : 'Closing time'}
                            type="time"
                            value={h.closeTime}
                            onChange={(e) => {
                              setHours((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, closeTime: e.target.value } : item
                                )
                              );
                            }}
                            className="text-xs px-2 py-1 border rounded"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 4: Services */}
        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBangla ? '৪. প্রদত্ত সেবাসমূহ' : '4. Services Offered'}
            </h2>

            <div className="space-y-2">
              {services.map((svc, i) => (
                <div key={i} className="flex justify-between items-center p-3 bg-app-elevated rounded-lg text-sm">
                  <div>
                    <div className="font-semibold text-content-primary">{svc.serviceName}</div>
                    <div className="text-xs text-content-secondary"><Clock className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {formatNumber(svc.durationMinutes, locale)} mins</div>
                  </div>
                  <div className="font-bold text-accent">৳{formatNumber(svc.price, locale)}</div>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t space-y-2">
              <span className="text-xs font-semibold text-content-secondary uppercase">
                {isBangla ? 'নতুন সেবা যোগ করুন:' : 'Add a service:'}
              </span>
              <div className="flex gap-2">
                <select
                  aria-label={isBangla ? 'সেবা' : 'Service'}
                  value={newServiceId}
                  onChange={(e) => setNewServiceId(e.target.value)}
                  className="flex-1 min-w-0 min-h-[48px] text-base px-3 border rounded-md bg-app-card text-content-primary"
                >
                  <option value="">{t('provider:onboarding.chooseService')}</option>
                  {catalogue.map((s) => (
                    <option key={s.id} value={s.id}>
                      {isBangla ? s.name_bn : s.name_en}
                    </option>
                  ))}
                </select>
                <input aria-label={isBangla ? 'মূল্য (৳)' : 'Price (৳)'}
                  type="number"
                  placeholder="৳"
                  value={newServicePrice}
                  onChange={(e) => setNewServicePrice(e.target.value)}
                  className="w-24 text-sm px-3 py-2 border rounded-md"
                />
                <Button variant="secondary" onClick={handleAddService}>
                  {isBangla ? 'যোগ' : 'Add'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Documents & Review */}
        {step === 5 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBangla ? '৫. ডকুমেন্টস ও যাচাইকরণ' : '5. Verification Documents'}
            </h2>

            <div className="space-y-2">
              <label htmlFor="provider-onboarding-3" className="text-sm font-medium text-content-primary block">
                {isBangla ? 'ট্রেড লাইসেন্স বা পেশাগত সার্টিফিকেটের লিংক:' : 'Trade License / BVC Certificate URLs:'}
              </label>
              <div className="flex gap-2">
                <input id="provider-onboarding-3"
                  type="url"
                  placeholder="https://example.com/license.pdf"
                  value={docUrl}
                  onChange={(e) => setDocUrl(e.target.value)}
                  className="flex-1 text-sm px-3 py-2 border rounded-md"
                />
                <Button variant="secondary" onClick={handleAddDoc}>
                  {isBangla ? 'যোগ' : 'Add'}
                </Button>
              </div>
              {documents.length > 0 && (
                <ul className="text-xs text-content-secondary list-disc pl-5 space-y-1">
                  {documents.map((d, i) => (
                    <li key={i} className="truncate">{d}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-app-elevated p-4 rounded-lg space-y-2 text-sm mt-4">
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBangla ? 'নাম:' : 'Clinic:'}</span>
                <span className="font-bold text-content-primary">{name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBangla ? 'ধরণ:' : 'Type:'}</span>
                <span className="font-medium text-content-primary capitalize">{type}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBangla ? 'ফোন:' : 'Phone:'}</span>
                <span className="font-medium text-content-primary">{phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBangla ? 'কাট-অফ:' : 'Cut-off:'}</span>
                <span className="font-medium text-content-primary">{formatNumber(cancelCutoffHours, locale)}h</span>
              </div>
            </div>
          </div>
        )}

        {/* Buttons */}
        <div className="flex justify-between pt-4 border-t">
          {step > 1 ? (
            <Button
              variant="secondary"
              onClick={() => setStep((s) => (s - 1) as any)}
              disabled={submitting}
            >
              {isBangla ? 'পূর্ববর্তী' : 'Back'}
            </Button>
          ) : (
            <div />
          )}

          {step < 5 ? (
            <Button
              variant="primary"
              onClick={() => {
                if (step === 1 && !name.trim()) {
                  setErrorMessage(isBangla ? 'ক্লিনিকের নাম লিখুন' : 'Please provide clinic name');
                  return;
                }
                if (step === 1 && !bdPhoneRegex.test(normalizeBdPhoneInput(phone))) {
                  setErrorMessage(t('rescue:validation.invalid_phone'));
                  return;
                }
                if (step === 2 && !address.trim()) {
                  setErrorMessage(isBangla ? 'ক্লিনিকের ঠিকানা লিখুন' : 'Please provide clinic address');
                  return;
                }
                if (step === 2 && !hasValidCoords) {
                  setErrorMessage(t('provider:onboarding.locationRequired'));
                  return;
                }
                if (step === 3 && !is24h && hours.every((h) => h.isClosed)) {
                  setErrorMessage(t('provider:onboarding.hoursRequired'));
                  return;
                }
                setErrorMessage(null);
                setStep((s) => (s + 1) as any);
              }}
            >
              {isBangla ? 'পরবর্তী' : 'Next'}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleSubmit}
              disabled={submitting || !name.trim() || !address.trim()}
            >
              {submitting
                ? (isBangla ? 'জমা হচ্ছে...' : 'Submitting...')
                : (isBangla ? 'যাচাইয়ের জন্য জমা দিন' : 'Submit for Verification')}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
