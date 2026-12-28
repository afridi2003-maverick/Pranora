'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Input, Textarea, ProgressBar, Check } from '@pranora/ui';
import {
  canRegisterShelter,
  getMyShelterProfile,
  registerShelter,
  storeDocuments,
  type ShelterProviderRow,
} from '@pranora/api';
import { shelterOnboardingSchema } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { DocumentField } from '../provider/DocumentField';
import { DHAKA_DISTRICT_ID, districtOptions, divisionOfDistrict } from '../../lib/districts';

const ALL_SPECIES = [
  { id: 'dog', labelEn: 'Dogs', labelBn: 'কুকুর' },
  { id: 'cat', labelEn: 'Cats', labelBn: 'বিড়াল' },
  { id: 'bird', labelEn: 'Birds', labelBn: 'পাখি' },
  { id: 'rabbit', labelEn: 'Rabbits', labelBn: 'খরগোশ' },
  { id: 'cow', labelEn: 'Cows / Cattle', labelBn: 'গরু' },
  { id: 'goat', labelEn: 'Goats / Sheep', labelBn: 'ছাগল' },
  { id: 'poultry', labelEn: 'Poultry', labelBn: 'হাঁস-মুরগি' },
  { id: 'other', labelEn: 'Other Wildlife', labelBn: 'অন্যান্য' },
] as const;

export function ShelterOnboarding() {
  const { t, locale } = useLocale();
  const isBn = locale === 'bn';
  const { supabase, isLive, needsSignIn } = useSession();

  const [own, , ownState] = useLiveData<ShelterProviderRow | null>(getMyShelterProfile, {
    empty: null,
    sample: null,
  });
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [addressBn, setAddressBn] = useState('');
  const [districtId, setDistrictId] = useState<number>(DHAKA_DISTRICT_ID);
  const [capacity, setCapacity] = useState<number>(50);
  const [supportedSpecies, setSupportedSpecies] = useState<string[]>(['dog', 'cat']);
  const [emergencyIntake, setEmergencyIntake] = useState(true);
  const [files, setFiles] = useState<File[]>([]);

  const toggleSpecies = (speciesId: string) => {
    if (supportedSpecies.includes(speciesId)) {
      if (supportedSpecies.length > 1) {
        setSupportedSpecies(supportedSpecies.filter((s) => s !== speciesId));
      }
    } else {
      setSupportedSpecies([...supportedSpecies, speciesId]);
    }
  };

  /** Checks the fields of every step. */
  const readForm = () =>
    shelterOnboardingSchema.safeParse({
      name,
      nameBn: nameBn.trim() || undefined,
      phone: phone.trim(),
      email: email.trim() || undefined,
      address,
      addressBn: addressBn.trim() || undefined,
      divisionId: divisionOfDistrict(districtId),
      districtId,
      capacity,
      supportedSpecies,
      emergencyIntake,
      documents: [],
    });

  const next = () => {
    const result = readForm();
    const wrong = new Set(result.success ? [] : result.error.issues.map((issue) => issue.path[0]));
    let problem: string | null = null;
    if (step === 1) {
      if (wrong.has('name')) problem = isBn ? 'শেল্টারের নাম কমপক্ষে ৩ অক্ষরে লিখুন।' : 'Enter a shelter name of at least 3 letters.';
      else if (wrong.has('phone')) problem = isBn ? 'সঠিক মোবাইল নম্বর লিখুন।' : 'Enter a valid mobile number.';
      else if (wrong.has('email')) problem = isBn ? 'সঠিক ইমেইল লিখুন।' : 'Enter a valid email address.';
    } else if (step === 2) {
      if (wrong.has('address')) problem = isBn ? 'পূর্ণ ঠিকানা লিখুন।' : 'Enter the full address.';
    } else if (wrong.has('capacity')) {
      problem = isBn ? 'ধারণক্ষমতা একটি পূর্ণ সংখ্যা হতে হবে।' : 'Capacity must be a whole number above zero.';
    }
    setErrorMessage(problem);
    if (!problem) setStep((s) => (s + 1) as typeof step);
  };

  const handleSubmit = async () => {
    if (needsSignIn) {
      setErrorMessage(t('common:signInNotice.message'));
      return;
    }
    const result = readForm();
    if (!result.success) {
      setErrorMessage(t('common:load.actionFailed'));
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      if (isLive) {
        let documents: string[];
        try {
          documents = await storeDocuments(supabase, files);
        } catch {
          setErrorMessage(t('provider:documents.uploadFailed'));
          return;
        }
        await registerShelter(supabase, { ...result.data, documents });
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
            {isBn ? 'শেল্টার সফলভাবে নিবন্ধিত হয়েছে!' : 'Shelter Registered Successfully!'}
          </h2>
          <p className="text-content-secondary leading-relaxed">
            {isBn
              ? 'আপনার আবেদন জমা নেওয়া হয়েছে। আমাদের টিম ২৪-৪৮ ঘণ্টার মধ্যে ডকুমেন্ট যাচাই করবে। এর মাঝে আপনি ড্যাশবোর্ড ঘুরে দেখতে পারেন।'
              : 'Your registration has been submitted. Our admin team will verify your documents within 24-48 hours. You can explore shelter dashboard in the meantime.'}
          </p>
          <div className="pt-4 flex justify-center gap-4">
            <Button
              variant="primary"
              // Loads the page anew, so the role that registering just added is known
              onClick={() => window.location.assign(`/${locale}/shelter/dashboard`)}
            >
              {isBn ? 'শেল্টার ড্যাশবোর্ডে যান' : 'Go to Shelter Dashboard'}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (ownState.status !== 'ready' || !canRegisterShelter(own)) {
    return (
      <div className="max-w-2xl mx-auto py-8 px-4">
        <LoadGate state={ownState}>
          <Card className="p-8 text-center space-y-4">
            <p className="text-content-primary">{t('rescue:shelter.already')}</p>
            <Button variant="primary" onClick={() => window.location.assign(`/${locale}/shelter/dashboard`)}>
              {t('rescue:shelter.dashboard')}
            </Button>
          </Card>
        </LoadGate>
      </div>
    );
  }

  const stepProgress = step === 1 ? 25 : step === 2 ? 50 : step === 3 ? 75 : 100;

  return (
    <div className="max-w-2xl mx-auto py-8 px-4 space-y-6">
      <div className="space-y-2 text-center md:text-left">
        <h1 className="text-3xl font-bold text-content-primary">
          {isBn ? 'আপনার শেল্টার নিবন্ধন করুন' : 'Register Your Shelter'}
        </h1>
        <p className="text-content-secondary">
          {isBn
            ? 'প্রাণী উদ্ধার, জরুরি সেবা ও দত্তক কার্যক্রম পরিচালনার জন্য প্রাণোরায় যোগ দিন।'
            : 'Join Pranora to manage animal rescues, emergency intakes, and adoption placements.'}
        </p>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-xs text-content-secondary font-medium">
          <span>{isBn ? `ধাপ ${formatNumber(step, 'bn')} এর ৪` : `Step ${step} of 4`}</span>
          <span>{formatNumber(stepProgress, locale)}%</span>
        </div>
        <ProgressBar value={stepProgress} colorScheme="green" />
      </div>

      {errorMessage && (
        <div role="alert" className="p-4 bg-danger-soft border border-danger-line rounded-lg text-sm text-danger">
          {errorMessage}
        </div>
      )}

      <Card className="p-6 md:p-8 space-y-6">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBn ? 'শেল্টারের প্রাথমিক তথ্য' : 'Shelter General Info'}
            </h2>
            <Input
              label={isBn ? 'শেল্টারের নাম (ইংরেজি) *' : 'Shelter Name (English) *'}
              placeholder={isBn ? 'যেমন: Dhaka Animal Rescue Shelter' : 'e.g. Dhaka Animal Rescue Shelter'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label={isBn ? 'শেল্টারের নাম (বাংলা)' : 'Shelter Name (Bangla)'}
              placeholder={isBn ? 'যেমন: ঢাকা এনিমেল রেসকিউ শেল্টার' : 'Optional Bangla name'}
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
            />
            <Input
              label={isBn ? 'অফিসিয়াল ফোন নম্বর *' : 'Official Contact Phone *'}
              placeholder="+8801XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <Input
              label={isBn ? 'ইমেইল ঠিকানা' : 'Official Email Address'}
              placeholder="contact@shelter.org"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBn ? 'ঠিকানা ও অবস্থান' : 'Location & Address'}
            </h2>
            <Textarea
              label={isBn ? 'পূর্ণ ঠিকানা (ইংরেজি) *' : 'Street Address / Facility Location *'}
              placeholder={isBn ? 'বাড়ি ১২, রোড ৪, সেক্টর ৭, উত্তরা, ঢাকা' : 'House 12, Road 4, Sector 7, Uttara, Dhaka'}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
            <Textarea
              label={isBn ? 'ঠিকানা (বাংলা)' : 'Address (Bangla)'}
              placeholder={isBn ? 'বাড়ি ১২, রোড ৪, উত্তরা, ঢাকা' : 'Optional address in Bangla'}
              value={addressBn}
              onChange={(e) => setAddressBn(e.target.value)}
            />
            <div>
              <label htmlFor="shelter-district" className="text-sm font-medium text-content-primary mb-1 block">
                {isBn ? 'জেলা' : 'District'}
              </label>
              <select
                id="shelter-district"
                className="w-full min-h-[48px] px-3 py-2 border rounded-md text-sm bg-app-card text-content-primary"
                value={districtId}
                onChange={(e) => setDistrictId(Number(e.target.value))}
              >
                {districtOptions(isBn).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBn ? 'ধারণক্ষমতা ও সেবা' : 'Capacity & Supported Animals'}
            </h2>
            <div>
              <label htmlFor="shelter-onboarding-1" className="text-sm font-medium text-content-primary mb-1 block">
                {isBn ? 'সর্বোচ্চ প্রাণী ধারণক্ষমতা' : 'Total Animal Capacity'}
              </label>
              <input id="shelter-onboarding-1"
                type="number"
                min="1"
                className="w-full px-3 py-2 border rounded-md text-sm"
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-content-primary mb-2 block">
                {isBn ? 'যেসব প্রাণীর আশ্রয় দেওয়া হয় *' : 'Supported Species *'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {ALL_SPECIES.map((spec) => {
                  const checked = supportedSpecies.includes(spec.id);
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => toggleSpecies(spec.id)}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border text-sm text-left transition-colors ${
                        checked
                          ? 'border-stroke-active bg-app-tinted text-accent font-medium'
                          : 'border-stroke-subtle hover:bg-app-elevated text-content-secondary'
                      }`}
                    >
                      <span className="w-4 h-4 rounded border flex items-center justify-center text-xs">
                        {checked ? <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : ''}
                      </span>
                      <span>{isBn ? spec.labelBn : spec.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <input
                type="checkbox"
                id="emergencyIntake"
                checked={emergencyIntake}
                onChange={(e) => setEmergencyIntake(e.target.checked)}
                className="w-4 h-4 text-accent rounded"
              />
              <label htmlFor="emergencyIntake" className="text-sm font-medium text-content-primary">
                {isBn
                  ? '২৪/৭ জরুরি উদ্ধার সেবা চালু রয়েছে'
                  : 'Available for 24/7 Emergency Intakes'}
              </label>
            </div>

            <DocumentField
              label={t('provider:documents.shelterLabel')}
              files={files}
              onChange={setFiles}
            />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-content-primary border-b pb-2">
              {isBn ? 'পর্যালোচনা ও নিশ্চিতকরণ' : 'Review & Submit'}
            </h2>
            <div className="bg-app-elevated p-4 rounded-lg space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBn ? 'শেল্টারের নাম:' : 'Shelter Name:'}</span>
                <span className="font-medium text-content-primary">{name || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBn ? 'যোগাযোগ:' : 'Phone:'}</span>
                <span className="font-medium text-content-primary">{phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBn ? 'ঠিকানা:' : 'Address:'}</span>
                <span className="font-medium text-content-primary max-w-[240px] truncate">{address || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBn ? 'ধারণক্ষমতা:' : 'Capacity:'}</span>
                <span className="font-medium text-content-primary">{formatNumber(capacity, locale)} {locale === 'bn' ? 'টি প্রাণী' : 'animals'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBn ? 'প্রাণীসমূহ:' : 'Species:'}</span>
                <span className="font-medium text-content-primary">{supportedSpecies.map((species) => t(`pets:species.${species}`)).join(', ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBn ? 'জরুরি সেবা:' : '24/7 Emergency:'}</span>
                <span className="font-medium text-content-primary">{emergencyIntake ? (isBn ? 'হ্যাঁ' : 'Yes') : (isBn ? 'না' : 'No')}</span>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-between pt-4 border-t">
          {step > 1 ? (
            <Button
              variant="secondary"
              onClick={() => setStep((s) => (s - 1) as typeof step)}
              disabled={submitting}
            >
              {isBn ? 'পূর্ববর্তী' : 'Back'}
            </Button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <Button
              variant="primary"
              onClick={next}
            >
              {isBn ? 'পরবর্তী' : 'Next'}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting
                ? (isBn ? 'জমা হচ্ছে...' : 'Submitting...')
                : (isBn ? 'যাচাইয়ের জন্য জমা দিন' : 'Submit for Verification')}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
