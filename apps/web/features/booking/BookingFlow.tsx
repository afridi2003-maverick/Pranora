'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Input, Textarea, ProgressBar } from '@pranora/ui';
import {
  getClinicFullDetail,
  getAllMockClinics,
  type ClinicFullDetail,
  getAvailableSlots,
  createBooking,
  type AvailableSlot,
  type AvailableSerial,
  type CreateBookingResult,
  type PetRow,
  listMyPets,
  createPaymentSession,
} from '@pranora/api';
import { PetPicker } from '../pets/PetPicker';
import { useSession } from '../../hooks/useSession';
import { SignInNotice } from '../../components/SignInNotice';

export interface BookingFlowProps {
  initialLocationId?: string;
  initialVetId?: string;
  initialServiceId?: string;
  initialBookingType?: 'slot' | 'serial';
  initialDate?: string;
  onSuccess?: (result: CreateBookingResult) => void;
  onCancel?: () => void;
}

/** Clinics work in Dhaka time, whatever the visitor's device is set to. */
const DHAKA = 'Asia/Dhaka';
const toDhakaDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: DHAKA });
const formatTime = (iso: string, isBangla: boolean) =>
  new Date(iso).toLocaleTimeString(isBangla ? 'bn-BD' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: DHAKA,
  });

function bookingErrorKey(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (/not available|no longer available|already booked|serials for this session/i.test(message)) return 'slotTaken';
  if (/closed on the selected date/i.test(message)) return 'closed';
  if (/not accepting bookings/i.test(message)) return 'notAccepting';
  if (/suspended or blocked/i.test(message)) return 'blocked';
  if (/authentication required|permission denied|jwt/i.test(message)) return 'signIn';
  return 'bookingFailed';
}

export function BookingFlow({
  initialLocationId,
  initialVetId,
  initialServiceId,
  initialBookingType,
  initialDate,
  onSuccess,
  onCancel,
}: BookingFlowProps) {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const { supabase, isLive, isAuthenticated, isLoading: isSessionLoading } = useSession();

  // ── 1. Flow Step State ──────────────────────────────────────
  // 1: Service, 2: Pet, 3: DateTime, 4: Problem, 5: Review & Confirm, 6: Success
  const [currentStep, setCurrentStep] = useState<number>(1);

  // ── 2. Data Loading State ───────────────────────────────────
  const [clinic, setClinic] = useState<ClinicFullDetail | null>(null);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || '');
  const [pets, setPets] = useState<PetRow[]>([]);
  const [loadingClinic, setLoadingClinic] = useState<boolean>(true);

  // ── 3. Booking Selections State ─────────────────────────────
  const [selectedServiceId, setSelectedServiceId] = useState<string>(initialServiceId || '');
  const [selectedPet, setSelectedPet] = useState<PetRow | null>(null);
  const [noPetProfile, setNoPetProfile] = useState<boolean>(false);
  const [selectedVetId] = useState<string>(initialVetId || '');

  // Default to today or initialDate (YYYY-MM-DD)
  const defaultDateStr = useMemo(() => {
    if (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate)) {
      return initialDate;
    }
    const d = new Date();
    return toDhakaDate(d);
  }, [initialDate]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultDateStr);
  const [scheduleMode, setScheduleMode] = useState<'slot' | 'serial'>(initialBookingType || 'slot');
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [serials, setSerials] = useState<AvailableSerial[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [selectedSerialNo, setSelectedSerialNo] = useState<number | null>(null);
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [isClinicClosed, setIsClinicClosed] = useState<boolean>(false);
  const [slotsFailed, setSlotsFailed] = useState<boolean>(false);
  const [slotsAttempt, setSlotsAttempt] = useState<number>(0);

  // Problem & Payment
  const [problemNote, setProblemNote] = useState<string>('');
  const [attachmentUrl, setAttachmentUrl] = useState<string>('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bkash' | 'nagad' | 'rocket' | 'card'>('cash');

  // Submission & Result
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [bookingResult, setBookingResult] = useState<CreateBookingResult | null>(null);

  // ── 4. Initial Clinic & Pets Loading ─────────────────────────
  useEffect(() => {
    if (isSessionLoading) return;
    let isMounted = true;
    async function loadInitial() {
      setLoadingClinic(true);
      try {
        // Demo mode opens a sample clinic; a live visitor has to choose a real one
        const targetLocId =
          selectedLocationId || (isLive ? '' : getAllMockClinics()[0]?.location.id) || '';
        if (targetLocId) {
          if (!selectedLocationId) setSelectedLocationId(targetLocId);
          const detail = await getClinicFullDetail(targetLocId, isLive ? supabase : null);
          if (isMounted && detail) {
            setClinic(detail);
            if (initialServiceId && detail.services.some((s) => s.id === initialServiceId)) {
              setSelectedServiceId(initialServiceId);
            } else if (detail.services.length > 0 && !selectedServiceId) {
              setSelectedServiceId(detail.services[0]!.id);
            }
          }
        }

        // Try to load user pets when authenticated
        try {
          if (isLive && isAuthenticated) {
            const petsResult = await listMyPets(supabase);
            const userPets = petsResult.data ?? [];
            if (isMounted && userPets.length > 0) {
              setPets(userPets);
              setSelectedPet(userPets[0]!);
            } else {
              setNoPetProfile(true);
            }
          } else {
            setNoPetProfile(true);
          }
        } catch {
          setNoPetProfile(true);
        }
      } catch (err) {
        console.error('Failed to initialize booking data:', err);
      } finally {
        if (isMounted) setLoadingClinic(false);
      }
    }

    loadInitial();
    return () => {
      isMounted = false;
    };
  }, [selectedLocationId, isLive, isAuthenticated, isSessionLoading]);

  // ── 5. Fetch Availability Slots / Serials when date/location changes ──
  useEffect(() => {
    let isMounted = true;
    async function fetchAvailability() {
      if (isSessionLoading || !selectedLocationId || !selectedDate) return;
      setLoadingSlots(true);
      setSlotsFailed(false);
      setIsClinicClosed(false);
      setSelectedSlot(null);
      setSelectedSerialNo(null);

      try {
        if (!isLive) {
          simulateSlotsFallback(selectedDate);
          return;
        }
        const response = await getAvailableSlots(supabase, {
          locationId: selectedLocationId,
          vetId: selectedVetId || undefined,
          date: selectedDate,
        });

        if (isMounted && response) {
          setIsClinicClosed(Boolean(response.isClosed));
          setScheduleMode(response.mode);
          setSlots(response.slots || []);
          setSerials(response.serials || []);
          if (response.nextAvailableSerial) {
            setSelectedSerialNo(response.nextAvailableSerial);
          }
        }
      } catch (err) {
        console.error('Failed to load availability:', err);
        if (isMounted) {
          setSlots([]);
          setSerials([]);
          setSlotsFailed(true);
        }
      } finally {
        if (isMounted) setLoadingSlots(false);
      }
    }

    fetchAvailability();
    return () => {
      isMounted = false;
    };
  }, [selectedLocationId, selectedVetId, selectedDate, isLive, isSessionLoading, slotsAttempt]);

  // Demo mode only
  const simulateSlotsFallback = (dateStr: string) => {
    const isSerialMode = initialBookingType === 'serial';
    setScheduleMode(isSerialMode ? 'serial' : 'slot');

    if (isSerialMode) {
      const generatedSerials: AvailableSerial[] = Array.from({ length: 15 }, (_, i) => ({
        serialNo: i + 1,
        sessionStart: `${dateStr}T11:00:00Z`,
        sessionEnd: `${dateStr}T14:00:00Z`,
        isAvailable: i !== 2 && i !== 4,
      }));
      setSerials(generatedSerials);
      setSelectedSerialNo(1);
    } else {
      const hourSlots = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];
      const generatedSlots: AvailableSlot[] = hourSlots.map((time, idx) => ({
        startsAt: `${dateStr}T${time}:00Z`,
        endsAt: `${dateStr}T${time}:00Z`,
        isAvailable: idx !== 1 && idx !== 5,
        capacity: 1,
        remainingCapacity: idx !== 1 && idx !== 5 ? 1 : 0,
      }));
      setSlots(generatedSlots);
      const firstAvailable = generatedSlots.find((s) => s.isAvailable);
      if (firstAvailable) setSelectedSlot(firstAvailable);
    }
  };

  // Selected Service Detail
  const selectedService = useMemo(() => {
    return clinic?.services.find((s) => s.id === selectedServiceId);
  }, [clinic, selectedServiceId]);

  // Next 7 days date options
  const upcomingDates = useMemo(() => {
    const list: { label: string; date: string; weekday: string }[] = [];
    const today = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const dateStr = toDhakaDate(d);
      const weekdayEn = d.toLocaleDateString('en-US', { weekday: 'short' });
      const weekdayBn = d.toLocaleDateString('bn-BD', { weekday: 'short' });
      const dayNum = d.getDate();
      list.push({
        date: dateStr,
        weekday: isBangla ? weekdayBn : weekdayEn,
        label: i === 0 ? (isBangla ? 'আজ' : 'Today') : i === 1 ? (isBangla ? 'কাল' : 'Tomorrow') : `${dayNum} ${weekdayEn}`,
      });
    }
    return list;
  }, [isBangla]);

  // Handle Add Attachment
  const handleAddAttachment = () => {
    if (!attachmentUrl.trim()) return;
    setAttachments([...attachments, attachmentUrl.trim()]);
    setAttachmentUrl('');
  };

  // ── 6. Final Booking Submission ──────────────────────────────
  const handleConfirmBooking = async () => {
    if (!clinic || !selectedServiceId) {
      setSubmitError(t('booking:errors.selectService'));
      return;
    }

    if (scheduleMode === 'slot' && !selectedSlot) {
      setSubmitError(t('booking:errors.selectSlot'));
      return;
    }

    if (scheduleMode === 'serial' && !selectedSerialNo) {
      setSubmitError(t('booking:errors.selectSerial'));
      return;
    }

    if (isLive && !isAuthenticated) {
      setSubmitError(t('booking:errors.signIn'));
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload = {
        petId: noPetProfile ? undefined : selectedPet?.id,
        locationId: clinic.location.id,
        vetId: selectedVetId || undefined,
        providerServiceId: selectedServiceId,
        type: scheduleMode === 'serial' ? ('serial' as const) : ('slot' as const),
        startsAt: scheduleMode === 'slot' ? selectedSlot?.startsAt : serials.find((s) => s.serialNo === selectedSerialNo)?.sessionStart,
        serialNo: scheduleMode === 'serial' ? selectedSerialNo || 1 : undefined,
        problemNote: problemNote.trim() || undefined,
        attachments,
        paymentMethod,
      };

      let result: CreateBookingResult;
      if (isLive) {
        result = await createBooking(supabase, payload);
      } else {
        // Demo mode only
        result = {
          bookingId: `bk-${Date.now()}`,
          code: `PRN-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
          status: 'pending',
          serialNo: scheduleMode === 'serial' ? selectedSerialNo : null,
          startsAt: payload.startsAt,
        };
      }

      // If user selected online payment (SSLCommerz: bKash, Nagad, Rocket, card)
      if (paymentMethod !== 'cash') {
        try {
          const session = await createPaymentSession(null as any, {
            bookingId: result.bookingId,
            amount: selectedService?.price || 500,
            method: paymentMethod,
            customerName: selectedPet?.name || 'Pet Owner',
            customerPhone: '01700000000',
          });
          if (session?.gatewayUrl && typeof window !== 'undefined') {
            window.location.href = session.gatewayUrl;
            return;
          }
        } catch {
          // Fall through to show confirmation with pending payment
        }
      }

      setBookingResult(result);
      setCurrentStep(6);
      if (onSuccess) onSuccess(result);
    } catch (err) {
      console.error('Booking failed:', err);
      setSubmitError(t(`booking:errors.${bookingErrorKey(err)}`));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step names
  const stepLabels = [
    t('booking:steps.service'),
    t('booking:steps.pet'),
    t('booking:steps.datetime'),
    t('booking:steps.details'),
    t('booking:steps.confirm'),
  ];

  if (loadingClinic) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
        <p className="text-sm text-content-secondary">{t('booking:slots.loading')}</p>
      </div>
    );
  }

  if (!clinic) {
    return (
      <Card className="w-full max-w-xl mx-auto p-8 text-center space-y-4">
        <p className="text-sm text-content-primary">{t('booking:errors.noLocation')}</p>
        <Button variant="primary" size="md" onClick={() => router.push(`/${locale}/clinics`)}>
          {t('booking:actions.chooseClinic')}
        </Button>
      </Card>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto bg-app-card rounded-2xl shadow-sm border border-stroke-subtle overflow-hidden">
      {/* ── Header & Clinic Summary ────────────────────────── */}
      <div className="bg-green-50/60 dark:bg-green-950/20 p-5 border-b border-stroke-subtle">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🏥</span>
            <div>
              <h1 className="text-lg font-bold text-content-primary">
                {isBangla ? clinic?.provider.nameBn || clinic?.provider.nameEn : clinic?.provider.nameEn || clinic?.provider.nameBn}
              </h1>
              <p className="text-xs text-content-secondary">
                {isBangla ? clinic?.location.addressBn || clinic?.location.addressEn : clinic?.location.addressEn || clinic?.location.addressBn}
              </p>
            </div>
          </div>
          {clinic?.location.is24h && (
            <Chip
              variant="status"
              statusType="confirmed"
              label={isBangla ? '২৪ ঘণ্টা' : '24/7'}
            />
          )}
        </div>

        {/* Step Progress Tracker */}
        {currentStep <= 5 && (
          <div className="mt-4">
            <ProgressBar value={(currentStep / 5) * 100} colorScheme="green" />
            <div className="flex justify-between items-center text-xs text-content-secondary font-medium mt-2">
              {stepLabels.map((label, idx) => (
                <span
                  key={idx}
                  className={`${currentStep === idx + 1 ? 'text-primary font-bold' : currentStep > idx + 1 ? 'text-content-primary' : 'text-content-tertiary'}`}
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="p-6">
        {isLive && !isSessionLoading && !isAuthenticated && currentStep <= 5 && (
          <SignInNotice message={t('booking:errors.signIn')} className="mb-4" />
        )}

        {submitError && (
          <div role="alert" className="mb-4 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl text-red-700 dark:text-red-400 text-sm">
            {submitError}
          </div>
        )}

        {/* ── STEP 1: SERVICE SELECTION ──────────────────────── */}
        {currentStep === 1 && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-content-primary flex items-center gap-2">
              <span>🩺</span> {t('booking:selectService')}
            </h2>

            {clinic?.services && clinic.services.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {clinic.services.map((svc) => {
                  const isSelected = selectedServiceId === svc.id;
                  return (
                    <Card
                      key={svc.id}
                      onClick={() => setSelectedServiceId(svc.id)}
                      className={`p-4 cursor-pointer transition-all border ${
                        isSelected
                          ? 'border-primary bg-green-50/50 dark:bg-green-950/30 ring-2 ring-primary/40'
                          : 'border-stroke-subtle hover:border-stroke-medium'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <div className={`font-semibold text-sm ${isSelected ? 'text-primary' : 'text-content-primary'}`}>
                            {isBangla ? svc.nameBn || svc.nameEn : svc.nameEn || svc.nameBn}
                          </div>
                          {svc.durationMinutes && (
                            <div className="text-xs text-content-secondary mt-1">
                              ⏱️ {svc.durationMinutes} {isBangla ? 'মিনিট' : 'mins'}
                            </div>
                          )}
                        </div>
                        <span className="font-bold text-sm text-green-700 dark:text-lime-400">
                          ৳{svc.price}
                        </span>
                      </div>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-6 text-content-secondary text-sm">
                {isBangla ? 'কোনো সেবা তালিকাভুক্ত নেই' : 'No services listed for this location'}
              </div>
            )}

            <div className="flex justify-between pt-4 border-t border-stroke-subtle">
              <Button variant="ghost" size="sm" onClick={() => onCancel?.() || router.back()}>
                {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!selectedServiceId}
                onClick={() => setCurrentStep(2)}
              >
                {t('booking:actions.next')} →
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 2: PET SELECTION ──────────────────────────── */}
        {currentStep === 2 && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-content-primary flex items-center gap-2">
              <span>🐾</span> {t('booking:selectPet')}
            </h2>

            {!noPetProfile && (
              <PetPicker
                pets={pets}
                selectedPetId={selectedPet?.id || null}
                onSelectPet={(pet) => {
                  setSelectedPet(pet);
                  setNoPetProfile(false);
                }}
                label={isBangla ? 'আপনার পোষা প্রাণী নির্বাচন করুন' : 'Select registered pet'}
              />
            )}

            <div className="mt-3 pt-3 border-t border-stroke-subtle">
              <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl border border-stroke-subtle hover:bg-surface-secondary/30">
                <input
                  type="checkbox"
                  checked={noPetProfile}
                  onChange={(e) => {
                    setNoPetProfile(e.target.checked);
                    if (e.target.checked) setSelectedPet(null);
                  }}
                  className="rounded text-primary focus:ring-primary w-4 h-4"
                />
                <span className="text-sm font-medium text-content-primary">
                  {isBangla
                    ? 'পোষা প্রাণীর প্রোফাইল নেই বা অন্য কোনো প্রাণী (অতিরিক্ত তথ্য ছাড়া)'
                    : 'No pet profile / Guest or stray animal'}
                </span>
              </label>
            </div>

            <div className="flex justify-between pt-4 border-t border-stroke-subtle">
              <Button variant="ghost" size="sm" onClick={() => setCurrentStep(1)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!selectedPet && !noPetProfile}
                onClick={() => setCurrentStep(3)}
              >
                {t('booking:actions.next')} →
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 3: DATE & TIME / SERIAL SELECTION ─────────── */}
        {currentStep === 3 && (
          <div className="space-y-5">
            <h2 className="text-base font-bold text-content-primary flex items-center gap-2">
              <span>📅</span> {t('booking:selectDate')}
            </h2>

            {/* Date Selection Pills */}
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
              {upcomingDates.map((item) => {
                const isSelected = selectedDate === item.date;
                return (
                  <button
                    key={item.date}
                    type="button"
                    onClick={() => setSelectedDate(item.date)}
                    className={`flex flex-col items-center min-w-[76px] px-3 py-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-white border-primary shadow-sm'
                        : 'bg-app-card border-stroke-subtle text-content-primary hover:border-stroke-medium'
                    }`}
                  >
                    <span className="text-[11px] opacity-80">{item.weekday}</span>
                    <span className="text-sm font-bold mt-0.5">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Slot or Serial Section */}
            <div className="pt-2">
              {loadingSlots ? (
                <div className="text-center py-8 text-sm text-content-secondary">
                  <div className="animate-spin inline-block rounded-full h-6 w-6 border-b-2 border-primary mb-2" />
                  <p>{t('booking:slots.loading')}</p>
                </div>
              ) : slotsFailed ? (
                <Card className="p-4 border-stroke-medium text-sm text-content-primary space-y-3" role="alert">
                  <p>{t('booking:errors.slotsFailed')}</p>
                  <Button variant="secondary" size="sm" onClick={() => setSlotsAttempt((n) => n + 1)}>
                    {t('booking:errors.retry')}
                  </Button>
                </Card>
              ) : isClinicClosed ? (
                <Card className="p-4 bg-amber-50 dark:bg-amber-950/30 border-amber-200 text-amber-800 dark:text-amber-300 text-sm">
                  ⚠️ {t('booking:slots.closed')}
                </Card>
              ) : scheduleMode === 'slot' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-content-primary">
                      ⏰ {t('booking:selectSlot')}
                    </h3>
                    <span className="text-xs text-content-secondary">
                      {slots.filter((s) => s.isAvailable).length} {t('booking:slots.available')}
                    </span>
                  </div>

                  {slots.length === 0 ? (
                    <p className="text-xs text-content-secondary py-4 text-center">
                      {t('booking:slots.noSlots')}
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {slots.map((slot, idx) => {
                        const isSelected = selectedSlot?.startsAt === slot.startsAt;
                        const timeLabel = formatTime(slot.startsAt, isBangla);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={!slot.isAvailable}
                            onClick={() => setSelectedSlot(slot)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                              !slot.isAvailable
                                ? 'opacity-40 bg-surface-secondary border-stroke-subtle cursor-not-allowed line-through'
                                : isSelected
                                ? 'bg-primary text-white border-primary ring-2 ring-primary/40'
                                : 'bg-app-card border-stroke-subtle hover:border-primary text-content-primary'
                            }`}
                          >
                            {timeLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Serial Mode UI */
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-content-primary">
                      🔢 {t('booking:serialMode')}
                    </h3>
                    {selectedSerialNo && (
                      <Chip
                        variant="filter"
                        isSelected
                        label={t('booking:serialInfo', { number: selectedSerialNo })}
                      />
                    )}
                  </div>

                  <p className="text-xs text-content-secondary">
                    {serials[0] &&
                      t('booking:slots.session', {
                        start: formatTime(serials[0].sessionStart, isBangla),
                        end: formatTime(serials[0].sessionEnd, isBangla),
                      })}
                  </p>

                  <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 pt-2">
                    {serials.map((serial) => {
                      const isSelected = selectedSerialNo === serial.serialNo;
                      return (
                        <button
                          key={serial.serialNo}
                          type="button"
                          disabled={!serial.isAvailable}
                          onClick={() => setSelectedSerialNo(serial.serialNo)}
                          className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer text-center ${
                            !serial.isAvailable
                              ? 'opacity-30 bg-surface-secondary cursor-not-allowed'
                              : isSelected
                              ? 'bg-primary text-white border-primary ring-2 ring-primary/40'
                              : 'bg-app-card border-stroke-subtle hover:border-primary text-content-primary'
                          }`}
                        >
                          #{serial.serialNo}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-4 border-t border-stroke-subtle">
              <Button variant="ghost" size="sm" onClick={() => setCurrentStep(2)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={scheduleMode === 'slot' ? !selectedSlot : !selectedSerialNo}
                onClick={() => setCurrentStep(4)}
              >
                {t('booking:actions.next')} →
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 4: PROBLEM & DETAILS ──────────────────────── */}
        {currentStep === 4 && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-content-primary flex items-center gap-2">
              <span>📝</span> {t('booking:problem.label')}
            </h2>

            <Textarea
              value={problemNote}
              onChange={(e) => setProblemNote(e.target.value)}
              placeholder={t('booking:problem.placeholder')}
              rows={4}
              className="w-full text-sm"
            />

            {/* Optional Photo Attachment */}
            <div className="space-y-2 pt-2">
              <label className="text-xs font-semibold text-content-secondary">
                {isBangla ? 'ছবি বা প্রেসক্রিপশনের লিঙ্ক (ঐচ্ছিক)' : 'Photo / Attachment URL (Optional)'}
              </label>
              <div className="flex gap-2">
                <Input
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 text-sm"
                />
                <Button variant="secondary" size="sm" onClick={handleAddAttachment}>
                  + {isBangla ? 'যোগ' : 'Add'}
                </Button>
              </div>
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {attachments.map((_, i) => (
                    <Chip
                      key={i}
                      label={isBangla ? `ছবি #${i + 1}` : `Photo #${i + 1}`}
                      onRemove={() => setAttachments(attachments.filter((_, idx) => idx !== i))}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-between pt-4 border-t border-stroke-subtle">
              <Button variant="ghost" size="sm" onClick={() => setCurrentStep(3)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button variant="primary" size="sm" onClick={() => setCurrentStep(5)}>
                {t('booking:actions.next')} →
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 5: REVIEW & PAYMENT ───────────────────────── */}
        {currentStep === 5 && (
          <div className="space-y-5">
            <h2 className="text-base font-bold text-content-primary flex items-center gap-2">
              <span>📋</span> {t('booking:confirmBooking')}
            </h2>

            {/* Summary Details Card */}
            <Card className="p-4 bg-surface-secondary/40 border-stroke-subtle space-y-2 text-sm">
              <div className="flex justify-between py-1 border-b border-stroke-subtle/60">
                <span className="text-content-secondary">{t('booking:summary.clinic')}:</span>
                <span className="font-semibold text-content-primary">
                  {isBangla ? clinic?.provider.nameBn : clinic?.provider.nameEn}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-stroke-subtle/60">
                <span className="text-content-secondary">{t('booking:summary.service')}:</span>
                <span className="font-semibold text-content-primary">
                  {selectedService ? (isBangla ? selectedService.nameBn : selectedService.nameEn) : '—'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-stroke-subtle/60">
                <span className="text-content-secondary">{t('booking:summary.pet')}:</span>
                <span className="font-semibold text-content-primary">
                  {selectedPet ? selectedPet.name : isBangla ? 'অন্যান্য প্রাণী' : 'General / Guest'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-stroke-subtle/60">
                <span className="text-content-secondary">{t('booking:summary.date')}:</span>
                <span className="font-semibold text-content-primary">{selectedDate}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-stroke-subtle/60">
                <span className="text-content-secondary">
                  {scheduleMode === 'slot' ? t('booking:summary.time') : t('booking:summary.serial')}:
                </span>
                <span className="font-semibold text-primary">
                  {scheduleMode === 'slot'
                    ? selectedSlot
                      ? formatTime(selectedSlot.startsAt, isBangla)
                      : '—'
                    : `#${selectedSerialNo}`}
                </span>
              </div>
              <div className="flex justify-between py-1 text-base font-bold text-green-700 dark:text-lime-400 pt-1">
                <span>{t('booking:summary.price')}:</span>
                <span>৳{selectedService?.price || 0}</span>
              </div>
            </Card>

            {/* Payment Method Selector (PAY-1 & PAY-2) */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-content-primary">
                💳 {t('booking:payment.method')}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Cash at clinic */}
                <div
                  onClick={() => setPaymentMethod('cash')}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                    paymentMethod === 'cash'
                      ? 'border-primary bg-green-50/50 dark:bg-green-950/20 ring-2 ring-primary/40'
                      : 'border-stroke-subtle hover:border-stroke-medium'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">💵</span>
                    <div>
                      <div className="font-bold text-xs text-content-primary">
                        {t('booking:payment.cash')}
                      </div>
                      <div className="text-[10px] text-content-secondary">
                        {t('booking:payment.cashDesc')}
                      </div>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'cash'}
                    readOnly
                    className="text-primary w-3.5 h-3.5"
                  />
                </div>

                {/* bKash */}
                <div
                  onClick={() => setPaymentMethod('bkash')}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                    paymentMethod === 'bkash'
                      ? 'border-primary bg-pink-50/50 dark:bg-pink-950/20 ring-2 ring-primary/40'
                      : 'border-stroke-subtle hover:border-stroke-medium'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">📱</span>
                    <div>
                      <div className="font-bold text-xs text-content-primary">
                        {isBangla ? 'বিকাশ (bKash)' : 'bKash Online'}
                      </div>
                      <div className="text-[10px] text-content-secondary">
                        {isBangla ? 'তাৎক্ষণিক পেমেন্ট ও নিশ্চিতকরণ' : 'Instant digital payment'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'bkash'}
                    readOnly
                    className="text-primary w-3.5 h-3.5"
                  />
                </div>

                {/* Nagad */}
                <div
                  onClick={() => setPaymentMethod('nagad')}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                    paymentMethod === 'nagad'
                      ? 'border-primary bg-orange-50/50 dark:bg-orange-950/20 ring-2 ring-primary/40'
                      : 'border-stroke-subtle hover:border-stroke-medium'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">⚡</span>
                    <div>
                      <div className="font-bold text-xs text-content-primary">
                        {isBangla ? 'নগদ (Nagad)' : 'Nagad Online'}
                      </div>
                      <div className="text-[10px] text-content-secondary">
                        {isBangla ? 'সহজ ও নিরাপদ মোবাইল পেমেন্ট' : 'Direct mobile banking'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'nagad'}
                    readOnly
                    className="text-primary w-3.5 h-3.5"
                  />
                </div>

                {/* Card / SSLCommerz */}
                <div
                  onClick={() => setPaymentMethod('card')}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                    paymentMethod === 'card'
                      ? 'border-primary bg-blue-50/50 dark:bg-blue-950/20 ring-2 ring-primary/40'
                      : 'border-stroke-subtle hover:border-stroke-medium'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">💳</span>
                    <div>
                      <div className="font-bold text-xs text-content-primary">
                        {isBangla ? 'ভিসা / মাস্টারকার্ড / ইন্টারনেট ব্যাংকিং' : 'Debit/Credit Cards'}
                      </div>
                      <div className="text-[10px] text-content-secondary">
                        {isBangla ? 'SSLCommerz সুরক্ষিত গেটওয়ে' : 'Secure SSLCommerz gateway'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'card'}
                    readOnly
                    className="text-primary w-3.5 h-3.5"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-4 border-t border-stroke-subtle">
              <Button variant="ghost" size="sm" onClick={() => setCurrentStep(4)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={isSubmitting}
                onClick={handleConfirmBooking}
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin inline-block rounded-full h-4 w-4 border-b-2 border-white" />
                    {isBangla ? 'বুকিং হচ্ছে...' : 'Booking...'}
                  </span>
                ) : (
                  t('booking:actions.submit')
                )}
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 6: SUCCESS CONFIRMATION ───────────────────── */}
        {currentStep === 6 && bookingResult && (
          <div className="text-center py-6 space-y-4">
            <div className="w-16 h-16 bg-green-100 dark:bg-green-950/60 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto text-3xl">
              ✓
            </div>

            <h2 className="text-xl font-bold text-content-primary">
              {t('booking:success.title')}
            </h2>
            <p className="text-sm text-content-secondary max-w-md mx-auto">
              {t('booking:success.subtitle')}
            </p>

            {/* Reference Code Box */}
            <div className="p-4 bg-surface-secondary/70 border border-primary/40 rounded-2xl max-w-sm mx-auto my-4">
              <span className="text-xs font-semibold text-content-secondary uppercase tracking-wider block mb-1">
                {t('booking:success.codeLabel')}
              </span>
              <span className="text-2xl font-mono font-bold text-primary tracking-widest">
                {bookingResult.code}
              </span>
            </div>

            {bookingResult.serialNo && (
              <p className="text-sm font-semibold text-content-primary">
                {t('booking:success.serialNotice', { serial: bookingResult.serialNo })}
              </p>
            )}

            <p className="text-xs text-content-secondary max-w-sm mx-auto">
              {t('booking:success.instructions')}
            </p>

            <div className="flex justify-center gap-3 pt-6 border-t border-stroke-subtle">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push(`/${locale}/clinics/${clinic?.location.id}`)}
              >
                {t('booking:actions.backToClinic')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  // Reset for new booking
                  setCurrentStep(1);
                  setBookingResult(null);
                }}
              >
                {isBangla ? 'নতুন বুকিং করুন' : 'Book Another'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
