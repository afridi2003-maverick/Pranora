'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { dhakaDay, formatNumber, useLocale } from '@pranora/i18n';
import {
  Card,
  Button,
  Check,
  House,
  MapPin,
  Stethoscope,
  Star,
  PawPrint,
  Calendar,
  CreditCard,
} from '@pranora/ui';
import {
  getHomeVisitClinics,
  submitHomeVisitRequest,
  type HomeVisitProviderOption,
  type HomeVisitBookingResult,
} from '@pranora/api';
import { DemoOnly } from '../../../../components/DemoOnly';

export default function HomeVisitPage() {
  return (
    <DemoOnly liveHref="/services/home_vet_visit/providers">
      <HomeVisitPageDemo />
    </DemoOnly>
  );
}

function HomeVisitPageDemo() {
  const router = useRouter();
  const { t, isBangla, locale } = useLocale();

  // State
  const [clinics, setClinics] = useState<HomeVisitProviderOption[]>([]);
  const [loadingClinics, setLoadingClinics] = useState(true);
  const [selectedClinicId, setSelectedClinicId] = useState<string>('');
  const [address, setAddress] = useState<string>('House 14, Road 7, Dhanmondi, Dhaka');
  const [lat] = useState<number>(23.7465);
  const [lng] = useState<number>(90.3752);

  // Form Fields
  const [petName, setPetName] = useState<string>('');
  const [petSpecies, setPetSpecies] = useState<'dog' | 'cat' | 'bird' | 'rabbit' | 'livestock'>('dog');
  const [visitDate, setVisitDate] = useState<string>(() => dhakaDay(1));
  const [timeSlot, setTimeSlot] = useState<'morning' | 'afternoon' | 'evening'>('morning');
  const [symptoms, setSymptoms] = useState<string>('');
  const [phone, setPhone] = useState<string>('+880 17');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'sslcommerz' | 'bkash'>('cash');

  const [submitting, setSubmitting] = useState(false);
  const [submittedBooking, setSubmittedBooking] = useState<HomeVisitBookingResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoadingClinics(true);
        const data = await getHomeVisitClinics(lat, lng);
        setClinics(data);
        if (data[0]) {
          setSelectedClinicId(data[0].clinicId);
        }
      } catch (err) {
        console.error('Failed to load home visit clinics:', err);
      } finally {
        setLoadingClinics(false);
      }
    }
    load();
  }, [lat, lng]);

  const selectedClinic = clinics.find((c) => c.clinicId === selectedClinicId) || clinics[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedClinic) {
      setErrorMsg(isBangla ? 'অনুগ্রহ করে একটি ক্লিনিক নির্বাচন করুন' : 'Please select a clinic');
      return;
    }
    if (!petName.trim()) {
      setErrorMsg(isBangla ? 'পোষা প্রাণীর নাম লিখুন' : 'Please enter pet name');
      return;
    }
    if (!address.trim() || address.length < 5) {
      setErrorMsg(isBangla ? 'সঠিক ও বিস্তারিত ঠিকানা লিখুন' : 'Please enter a valid detailed address');
      return;
    }
    if (!phone.trim() || phone.length < 8) {
      setErrorMsg(isBangla ? 'যোগাযোগের মোবাইল নম্বর লিখুন' : 'Please enter a valid phone number');
      return;
    }
    if (!symptoms.trim() || symptoms.length < 3) {
      setErrorMsg(isBangla ? 'সমস্যা বা লক্ষণ উল্লেখ করুন' : 'Please describe symptoms or reason for visit');
      return;
    }

    try {
      setSubmitting(true);
      const res = await submitHomeVisitRequest({
        clinicId: selectedClinic.clinicId,
        locationId: selectedClinic.locationId,
        petName,
        petSpecies,
        visitDate,
        timeSlot,
        address,
        lat,
        lng,
        symptoms,
        phone,
        paymentMethod,
      });
      setSubmittedBooking(res);
    } catch (err) {
      console.error('Request failed', err);
      setErrorMsg(t('common:load.actionFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedBooking) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Card className="p-8 text-center bg-app-card border border-stroke-active shadow-md">
          <div className="w-16 h-16 bg-app-tinted text-accent rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
            <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-bold text-content-primary mb-2">
            {isBangla ? 'হোম ভিজিট অনুরোধ সফল হয়েছে!' : 'Home Visit Request Submitted!'}
          </h2>
          <p className="text-content-secondary mb-6">
            {isBangla
              ? 'ক্লিনিক শীঘ্রই আপনার সাথে ফোনে যোগাযোগ করে সময় নিশ্চিত করবে।'
              : 'The clinic will contact you shortly via phone to confirm doctor dispatch.'}
          </p>

          <div className="bg-app-elevated rounded-lg p-5 mb-6 text-left space-y-2 border border-stroke-subtle">
            <div className="flex justify-between border-b pb-2 border-stroke-subtle">
              <span className="text-content-secondary">{isBangla ? 'ট্র্যাকিং কোড:' : 'Tracking Code:'}</span>
              <span className="font-mono font-bold text-accent">{submittedBooking.code}</span>
            </div>
            <div className="flex justify-between border-b pb-2 border-stroke-subtle">
              <span className="text-content-secondary">{isBangla ? 'প্রাণীর নাম:' : 'Pet Name:'}</span>
              <span className="font-semibold text-content-primary">{submittedBooking.petName}</span>
            </div>
            <div className="flex justify-between border-b pb-2 border-stroke-subtle">
              <span className="text-content-secondary">{isBangla ? 'ভিজিটের তারিখ:' : 'Visit Date:'}</span>
              <span className="font-semibold text-content-primary">{submittedBooking.visitDate}</span>
            </div>
            <div className="flex justify-between border-b pb-2 border-stroke-subtle">
              <span className="text-content-secondary">{isBangla ? 'সময়:' : 'Time Slot:'}</span>
              <span className="font-semibold text-content-primary">
                {submittedBooking.timeSlot === 'morning'
                  ? (isBangla ? 'সকাল ১০টা – দুপুর ১টা' : 'Morning (10am–1pm)')
                  : submittedBooking.timeSlot === 'afternoon'
                  ? (isBangla ? 'দুপুর ২টা – বিকাল ৫টা' : 'Afternoon (2pm–5pm)')
                  : (isBangla ? 'সন্ধ্যা ৬টা – রাত ৯টা' : 'Evening (6pm–9pm)')}
              </span>
            </div>
            <div className="flex justify-between border-b pb-2 border-stroke-subtle">
              <span className="text-content-secondary">{isBangla ? 'ঠিকানা:' : 'Address:'}</span>
              <span className="font-semibold text-content-primary">{submittedBooking.address}</span>
            </div>
            <div className="flex justify-between pt-2">
              <span className="text-content-secondary font-bold">{isBangla ? 'মোট আনুমানিক ফি:' : 'Total Estimated Fee:'}</span>
              <span className="font-bold text-accent text-lg">৳ {formatNumber(submittedBooking.totalFee, locale)}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button
              variant="primary"
              onClick={() => router.push(`/${locale}/services`)}
            >
              {isBangla ? 'অন্যান্য সেবা দেখুন' : 'Browse Services'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setSubmittedBooking(null);
                setPetName('');
                setSymptoms('');
              }}
            >
              {isBangla ? 'নতুন অনুরোধ করুন' : 'Submit Another Request'}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-3xl"><House className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <h1 className="text-2xl sm:text-3xl font-bold text-content-primary">
            {isBangla ? 'বাসায় ডাক্তার (হোম ভিজিট)' : 'Home Vet Visit Request'}
          </h1>
        </div>
        <p className="text-content-secondary">
          {isBangla
            ? 'ক্লিনিকে না গিয়ে অভিজ্ঞ ভেটেরিনারি ডাক্তারকে আপনার বাসায় ডাকুন। বিশ্বস্ত চিকিৎসা সেবা।'
            : 'Request a licensed veterinary doctor to visit your home. Professional healthcare at your doorstep.'}
        </p>
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 bg-danger-soft border border-danger-line text-danger rounded-lg text-sm">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Address & Location Check */}
        <Card className="p-5 border border-stroke-subtle shadow-sm">
          <h2 className="text-lg font-bold text-content-primary mb-3 flex items-center gap-2">
            <span><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span> {isBangla ? '১. আপনার ঠিকানা ও কভারেজ এলাকা' : '1. Your Address & Coverage'}
          </h2>
          <div>
            <label htmlFor="home-visit-1" className="block text-sm font-medium text-content-secondary mb-1">
              {isBangla ? 'বিস্তারিত ঠিকানা (বাড়ি, রোড, এলাকা)' : 'Detailed Address (House, Road, Area)'}
            </label>
            <input id="home-visit-1"
              type="text"
              className="w-full border border-stroke-subtle rounded-lg px-3 py-2 text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. House 14, Road 7, Dhanmondi, Dhaka"
              required
            />
          </div>
        </Card>

        {/* Step 2: Clinic Selection */}
        <Card className="p-5 border border-stroke-subtle shadow-sm">
          <h2 className="text-lg font-bold text-content-primary mb-3 flex items-center gap-2">
            <span><Stethoscope className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span> {isBangla ? '২. হোম ভিজিট প্রদানকারী ক্লিনিক নির্বাচন' : '2. Select Home Visit Clinic'}
          </h2>

          {loadingClinics ? (
            <p className="text-sm text-content-secondary">{isBangla ? 'ক্লিনিক খোঁজা হচ্ছে...' : 'Finding clinics...'}</p>
          ) : clinics.length === 0 ? (
            <p className="text-sm text-warning bg-warning-soft p-3 rounded">
              {isBangla ? 'আপনার এলাকায় কোনো হোম ভিজিট ক্লিনিক পাওয়া যায়নি।' : 'No home visit clinics found in your area.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {clinics.map((c) => {
                const isSelected = selectedClinicId === c.clinicId;
                return (
                  <div
                    key={c.clinicId}
                    onClick={() => setSelectedClinicId(c.clinicId)}
                    className={`cursor-pointer p-4 rounded-xl border-2 transition-all ${
                      isSelected
                        ? 'border-stroke-active bg-app-tinted shadow-sm'
                        : 'border-stroke-subtle hover:border-stroke-active bg-app-card'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-bold text-content-primary text-base">
                        {isBangla ? c.nameBn : c.nameEn}
                      </h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-app-tinted text-accent">
                        <Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {formatNumber(c.ratingAvg, locale)} ({formatNumber(c.ratingCount, locale)})
                      </span>
                    </div>

                    <p className="text-xs text-content-secondary mb-3">
                      <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? c.addressBn : c.addressEn} ({formatNumber(c.distanceKm, locale)} km {isBangla ? 'দূরে' : 'away'})
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-stroke-subtle text-xs">
                      <div>
                        <span className="text-content-secondary">{isBangla ? 'কভারেজ রেঞ্জ:' : 'Coverage:'} </span>
                        <span className="font-semibold text-content-primary">{formatNumber(c.homeVisitRadiusKm, locale)} {isBangla ? 'কিমি' : 'km'}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-content-secondary">{isBangla ? 'আনুমানিক ফি:' : 'Est. Fee:'} </span>
                        <span className="font-bold text-accent text-sm">৳ {formatNumber(c.totalFee, locale)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Step 3: Pet Info */}
        <Card className="p-5 border border-stroke-subtle shadow-sm">
          <h2 className="text-lg font-bold text-content-primary mb-3 flex items-center gap-2">
            <span><PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span> {isBangla ? '৩. পোষা প্রাণীর তথ্য' : '3. Pet Details'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label htmlFor="home-visit-2" className="block text-sm font-medium text-content-secondary mb-1">
                {isBangla ? 'প্রাণীর নাম *' : 'Pet Name *'}
              </label>
              <input id="home-visit-2"
                type="text"
                className="w-full border border-stroke-subtle rounded-lg px-3 py-2 text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder="e.g. Milo / বাঘা"
                required
              />
            </div>

            <div>
              <label htmlFor="home-visit-3" className="block text-sm font-medium text-content-secondary mb-1">
                {isBangla ? 'প্রাণীর প্রজাতি *' : 'Pet Species *'}
              </label>
              <select id="home-visit-3"
                className="w-full border border-stroke-subtle rounded-lg px-3 py-2 text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
                value={petSpecies}
                onChange={(e) => setPetSpecies(e.target.value as typeof petSpecies)}
              >
                <option value="dog">{isBangla ? 'কুকুর' : 'Dog'}</option>
                <option value="cat">{isBangla ? 'বিড়াল' : 'Cat'}</option>
                <option value="bird">{isBangla ? 'পাখি' : 'Bird'}</option>
                <option value="rabbit">{isBangla ? 'খরগোশ' : 'Rabbit'}</option>
                <option value="livestock">{isBangla ? 'গবাদি পশু' : 'Livestock'}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="home-visit-4" className="block text-sm font-medium text-content-secondary mb-1">
              {isBangla ? 'সমস্যা / লক্ষণ বিস্তারিত লিখুন *' : 'Describe Symptoms / Reason *'}
            </label>
            <textarea id="home-visit-4"
              rows={3}
              className="w-full border border-stroke-subtle rounded-lg px-3 py-2 text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder={
                isBangla
                  ? 'যেমন: গত দুই দিন ধরে বমি করছে, খাবার খাচ্ছে না, অলস হয়ে শুয়ে থাকে...'
                  : 'e.g. Vomiting since yesterday, lethargic, loss of appetite...'
              }
              required
            />
          </div>
        </Card>

        {/* Step 4: Date & Slot */}
        <Card className="p-5 border border-stroke-subtle shadow-sm">
          <h2 className="text-lg font-bold text-content-primary mb-3 flex items-center gap-2">
            <span><Calendar className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span> {isBangla ? '৪. ভিজিটের তারিখ ও সময়' : '4. Date & Time Slot'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="home-visit-5" className="block text-sm font-medium text-content-secondary mb-1">
                {isBangla ? 'তারিখ *' : 'Visit Date *'}
              </label>
              <input id="home-visit-5"
                type="date"
                className="w-full border border-stroke-subtle rounded-lg px-3 py-2 text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-content-secondary mb-1">
                {isBangla ? 'সময় নির্ধারণ করুন *' : 'Pick Time Window *'}
              </label>
              <div className="flex flex-col gap-2">
                {([
                  { id: 'morning', labelBn: 'সকাল ১০টা – দুপুর ১টা', labelEn: 'Morning (10:00 AM – 1:00 PM)' },
                  { id: 'afternoon', labelBn: 'দুপুর ২টা – বিকাল ৫টা', labelEn: 'Afternoon (2:00 PM – 5:00 PM)' },
                  { id: 'evening', labelBn: 'সন্ধ্যা ৬টা – রাত ৯টা', labelEn: 'Evening (6:00 PM – 9:00 PM)' },
                ] as const).map((s) => (
                  <label
                    key={s.id}
                    className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      timeSlot === s.id ? 'bg-app-tinted border-stroke-active font-semibold' : 'border-stroke-subtle'
                    }`}
                  >
                    <input
                      type="radio"
                      name="slot"
                      checked={timeSlot === s.id}
                      onChange={() => setTimeSlot(s.id)}
                      className="text-accent focus:ring-stroke-focus"
                    />
                    <span className="text-sm text-content-primary">
                      {isBangla ? s.labelBn : s.labelEn}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Step 5: Contact & Payment */}
        <Card className="p-5 border border-stroke-subtle shadow-sm">
          <h2 className="text-lg font-bold text-content-primary mb-3 flex items-center gap-2">
            <span><CreditCard className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span> {isBangla ? '৫. যোগাযোগ ও পেমেন্ট' : '5. Contact & Payment'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label htmlFor="home-visit-6" className="block text-sm font-medium text-content-secondary mb-1">
                {isBangla ? 'মোবাইল নম্বর *' : 'Phone Number *'}
              </label>
              <input id="home-visit-6"
                type="tel"
                className="w-full border border-stroke-subtle rounded-lg px-3 py-2 text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1712-345678"
                required
              />
            </div>

            <div>
              <label htmlFor="home-visit-7" className="block text-sm font-medium text-content-secondary mb-1">
                {isBangla ? 'পেমেন্ট মাধ্যম *' : 'Payment Method *'}
              </label>
              <select id="home-visit-7"
                className="w-full border border-stroke-subtle rounded-lg px-3 py-2 text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
              >
                <option value="cash">{isBangla ? 'ক্যাশ অন ভিজিট (ডাক্তারকে সরাসরি)' : 'Cash on Visit'}</option>
                <option value="sslcommerz">{isBangla ? 'অনলাইন পেমেন্ট (SSLCommerz)' : 'Online Payment (SSLCommerz)'}</option>
                <option value="bkash">{isBangla ? 'বিকাশ / নগদ' : 'bKash / Nagad'}</option>
              </select>
            </div>
          </div>

          {selectedClinic && (
            <div className="bg-app-tinted p-4 rounded-xl border border-stroke-active mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-content-secondary">{isBangla ? 'ডাক্তার কনসালটেশন ফি:' : 'Vet Consultation Fee:'}</span>
                <span className="font-semibold text-content-primary">৳ {formatNumber(selectedClinic.baseFee, locale)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-content-secondary">
                  {isBangla ? `যাতায়াত ভাতা (${formatNumber(selectedClinic.distanceKm, 'bn')} কিমি):` : `Travel Allowance (${selectedClinic.distanceKm} km):`}
                </span>
                <span className="font-semibold text-content-primary">৳ {formatNumber(selectedClinic.travelFee, locale)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-stroke-active font-bold text-base">
                <span className="text-accent">{isBangla ? 'সর্বমোট প্রদেয়:' : 'Total Payable:'}</span>
                <span className="text-accent">৳ {formatNumber(selectedClinic.totalFee, locale)}</span>
              </div>
            </div>
          )}
        </Card>

        {/* Submit Button */}
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.back()}
          >
            {isBangla ? 'বাতিল' : 'Cancel'}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={submitting || clinics.length === 0}
          >
            {submitting
              ? (isBangla ? 'অনুরোধ পাঠানো হচ্ছে...' : 'Submitting Request...')
              : (isBangla ? 'হোম ভিজিট নিশ্চিত করুন' : 'Confirm Home Visit Request')}
          </Button>
        </div>
      </form>
    </div>
  );
}
