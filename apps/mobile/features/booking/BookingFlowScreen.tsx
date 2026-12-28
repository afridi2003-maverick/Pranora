import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator } from '../theme/primitives';
import { useRouter } from 'expo-router';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import {
  bookingErrorKey,
  createBooking,
  getAllMockClinics,
  getClinicFullDetail,
  type ClinicFullDetail,
  type CreateBookingResult,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { formatVisitDay, formatVisitTime } from '../../lib/booking';
import { PetPicker } from '../pets/PetPicker';
import { useVisitTime, VisitTimePicker } from './VisitTimePicker';

function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  onPress,
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  onPress?: () => void;
  className?: string;
}) {
  const base = 'flex-row items-center justify-center rounded-xl min-h-[48px]';
  const sizeStyle = size === 'sm' ? 'py-2 px-3' : 'py-3 px-4';
  const variantStyle =
    variant === 'primary'
      ? 'bg-green-600 active:bg-green-700'
      : variant === 'secondary' || variant === 'outline'
      ? 'border border-green-600 bg-white active:bg-green-50'
      : 'bg-transparent active:bg-gray-100';
  const textStyle =
    variant === 'primary'
      ? 'text-white font-bold'
      : variant === 'secondary' || variant === 'outline'
      ? 'text-green-700 font-semibold'
      : 'text-gray-700 font-medium';

  return (
    <TouchableOpacity
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.8}
      className={`${base} ${sizeStyle} ${variantStyle} ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      <Text className={`text-sm ${textStyle}`}>{children}</Text>
    </TouchableOpacity>
  );
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <View className={`bg-white rounded-xl border border-gray-200 ${className}`}>
      {children}
    </View>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <View className="bg-green-100 rounded-full px-2.5 py-0.5 border border-green-200">
      <Text className="text-xs font-semibold text-green-800">{label}</Text>
    </View>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <View className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
      <View
        className="h-full bg-green-600 rounded-full"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </View>
  );
}

export interface BookingFlowScreenProps {
  initialLocationId?: string;
  initialVetId?: string;
  initialServiceId?: string;
  initialDate?: string;
}

export function BookingFlowScreen({
  initialLocationId,
  initialVetId,
  initialServiceId,
  initialDate,
}: BookingFlowScreenProps) {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();

  // 1: Service, 2: Pet, 3: DateTime, 4: Problem, 5: Review, 6: Success
  const [currentStep, setCurrentStep] = useState<number>(1);

  const [clinic, clinicState] = useLiveData<ClinicFullDetail | null>(
    async (client) => (initialLocationId ? getClinicFullDetail(initialLocationId, client) : null),
    {
      empty: null,
      sample: getAllMockClinics().find((c) => c.location.id === initialLocationId) ?? null,
      deps: [initialLocationId],
    }
  );
  const [chosenServiceId, setChosenServiceId] = useState(initialServiceId);
  const selectedService = clinic?.services.find((s) => s.id === chosenServiceId) ?? clinic?.services[0];

  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets();
  const [skipsPet, setSkipsPet] = useState(false);
  const pet = skipsPet ? null : selectedPet;

  const time = useVisitTime({ locationId: initialLocationId ?? '', vetId: initialVetId, initialDate });
  const visitTime = time.choice
    ? time.choice.type === 'serial'
      ? formatVisitDay(time.choice.startsAt, locale)
      : formatVisitTime(time.choice.startsAt, locale)
    : '';

  const [problemNote, setProblemNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [bookingResult, setBookingResult] = useState<CreateBookingResult | null>(null);

  const handleConfirm = async () => {
    const { choice } = time;
    if (isSubmitting || !clinic || !selectedService) return;
    if (!choice) {
      setSubmitError(t('booking:errors.slotTaken'));
      setCurrentStep(3);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    let created: CreateBookingResult | null = null;
    let errorKey = '';
    const { error } = await clinicState.save(
      async (client) => {
        created = await createBooking(client, {
          petId: pet?.id,
          locationId: clinic.location.id,
          vetId: initialVetId || undefined,
          providerServiceId: selectedService.id,
          type: choice.type,
          // Without a serial number the clinic's next free one is given
          startsAt: choice.startsAt,
          problemNote: problemNote.trim() || undefined,
          attachments: [],
          paymentMethod: 'cash',
        });
      },
      (cause) => {
        errorKey = bookingErrorKey(cause);
        return t(`booking:errors.${errorKey}`);
      }
    );
    setIsSubmitting(false);

    if (created) {
      setBookingResult(created);
      setCurrentStep(6);
      return;
    }
    setSubmitError(error ?? t('booking:errors.bookingFailed'));
    if (errorKey === 'slotTaken' || errorKey === 'closed') {
      time.state.retry();
      setCurrentStep(3);
    }
  };

  const stepLabels = [
    t('booking:steps.service'),
    t('booking:steps.pet'),
    t('booking:steps.datetime'),
    t('booking:steps.details'),
    t('booking:steps.confirm'),
  ];

  if (clinicState.status !== 'ready' || petsState.status !== 'ready') {
    return <LoadGate state={clinicState.status === 'ready' ? petsState : clinicState}>{null}</LoadGate>;
  }

  if (!clinic) {
    return (
      <View className="flex-1 bg-white p-4">
        <AppStateView
          icon="clinic"
          title={t('booking:errors.noLocation')}
          actionTitle={t('booking:actions.chooseClinic')}
          onAction={() => router.navigate('/clinics' as never)}
        />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-white">
      {/* Clinic Header */}
      <View className="bg-green-50 p-4 border-b border-gray-200">
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-1 mr-2">
            <Text className="text-base font-bold text-gray-900">
              {isBangla ? clinic.provider.nameBn || clinic.provider.nameEn : clinic.provider.nameEn || clinic.provider.nameBn}
            </Text>
            <Text className="text-xs text-gray-500 mt-0.5">
              {isBangla ? clinic.location.addressBn || clinic.location.addressEn : clinic.location.addressEn || clinic.location.addressBn}
            </Text>
          </View>
          {clinic.location.is24h && (
            <Chip label={isBangla ? '২৪ ঘণ্টা' : '24/7'} />
          )}
        </View>

        {currentStep <= 5 && (
          <View className="mt-3">
            <ProgressBar value={(currentStep / 5) * 100} />
            <View className="flex-row justify-between mt-1">
              {stepLabels.map((label, idx) => (
                <Text
                  key={idx}
                  className={`text-[10px] ${currentStep === idx + 1 ? 'text-primary font-bold' : 'text-gray-400'}`}
                >
                  {label}
                </Text>
              ))}
            </View>
          </View>
        )}
      </View>

      <View className="p-4">
        {submitError && (
          <View className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
            <Text accessibilityRole="alert" className="text-red-700 text-sm">{submitError}</Text>
          </View>
        )}

        {/* STEP 1: SERVICE */}
        {currentStep === 1 && (
          <View className="space-y-4">
            <Text className="text-sm font-bold text-gray-900 mb-2">
              🩺 {t('booking:selectService')}
            </Text>

            {clinic.services.length === 0 && (
              <Text className="text-sm text-gray-500 py-4">{t('booking:errors.noServices')}</Text>
            )}
            {clinic.services.map((svc) => {
              const isSelected = selectedService?.id === svc.id;
              return (
                <TouchableOpacity
                  key={svc.id}
                  onPress={() => setChosenServiceId(svc.id)}
                  className={`p-3.5 mb-2.5 rounded-xl border flex-row justify-between items-center ${
                    isSelected ? 'border-primary bg-green-50/60' : 'border-gray-200 bg-white'
                  }`}
                  activeOpacity={0.7}
                >
                  <View className="flex-1 mr-3">
                    <Text className={`text-sm font-semibold ${isSelected ? 'text-primary' : 'text-gray-900'}`}>
                      {isBangla ? svc.nameBn || svc.nameEn : svc.nameEn || svc.nameBn}
                    </Text>
                    {!!svc.durationMinutes && (
                      <Text className="text-xs text-gray-500 mt-0.5">
                        ⏱️ {formatNumber(svc.durationMinutes, locale)} {isBangla ? 'মিনিট' : 'mins'}
                      </Text>
                    )}
                  </View>
                  <Text className="text-sm font-bold text-green-700">{formatCurrency(svc.price, locale)}</Text>
                </TouchableOpacity>
              );
            })}

            <View className="flex-row justify-between pt-4 border-t border-gray-100">
              <Button variant="ghost" size="sm" onPress={() => router.back()}>
                {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!selectedService}
                onPress={() => setCurrentStep(2)}
              >
                {t('booking:actions.next')} →
              </Button>
            </View>
          </View>
        )}

        {/* STEP 2: PET */}
        {currentStep === 2 && (
          <View className="space-y-4">
            <Text className="text-sm font-bold text-gray-900 mb-2">
              🐾 {t('booking:selectPet')}
            </Text>

            {pets.length > 0 && !skipsPet && (
              <PetPicker
                pets={pets}
                selectedPetId={pet?.id ?? null}
                onSelectPet={setSelectedPet}
              />
            )}

            <TouchableOpacity
              onPress={() => setSkipsPet(!skipsPet)}
              disabled={pets.length === 0}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !pet }}
              className="flex-row items-center p-3 rounded-xl border border-gray-200 mt-2"
              activeOpacity={0.7}
            >
              <View
                className={`w-4 h-4 rounded border mr-2.5 items-center justify-center ${
                  !pet ? 'bg-primary border-primary' : 'border-gray-300'
                }`}
              >
                {!pet && <Text className="text-white text-[10px] font-bold">✓</Text>}
              </View>
              <Text className="text-xs text-gray-700 flex-1">
                {isBangla ? 'পোষা প্রাণীর প্রোফাইল ছাড়া' : 'No pet profile / Guest animal'}
              </Text>
            </TouchableOpacity>

            <View className="flex-row justify-between pt-4 border-t border-gray-100 mt-4">
              <Button variant="ghost" size="sm" onPress={() => setCurrentStep(1)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onPress={() => setCurrentStep(3)}
              >
                {t('booking:actions.next')} →
              </Button>
            </View>
          </View>
        )}

        {/* STEP 3: DATE & TIME */}
        {currentStep === 3 && (
          <View className="space-y-4">
            <VisitTimePicker time={time} />

            <View className="flex-row justify-between pt-4 border-t border-gray-100 mt-4">
              <Button variant="ghost" size="sm" onPress={() => setCurrentStep(2)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!time.choice}
                onPress={() => {
                  setSubmitError(null);
                  setCurrentStep(4);
                }}
              >
                {t('booking:actions.next')} →
              </Button>
            </View>
          </View>
        )}

        {/* STEP 4: PROBLEM */}
        {currentStep === 4 && (
          <View className="space-y-4">
            <Text className="text-sm font-bold text-gray-900 mb-2">
              📝 {t('booking:problem.label')}
            </Text>

            <TextInput
              value={problemNote}
              onChangeText={setProblemNote}
              placeholder={t('booking:problem.placeholder')}
              multiline
              numberOfLines={4}
              maxLength={1000}
              accessibilityLabel={t('booking:problem.label')}
              className="p-3 border border-gray-300 rounded-xl text-xs text-gray-900 bg-white"
              textAlignVertical="top"
            />

            <View className="flex-row justify-between pt-4 border-t border-gray-100 mt-4">
              <Button variant="ghost" size="sm" onPress={() => setCurrentStep(3)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button variant="primary" size="sm" onPress={() => setCurrentStep(5)}>
                {t('booking:actions.next')} →
              </Button>
            </View>
          </View>
        )}

        {/* STEP 5: CONFIRM */}
        {currentStep === 5 && (
          <View className="space-y-4">
            <Text className="text-sm font-bold text-gray-900 mb-2">
              📋 {t('booking:confirmBooking')}
            </Text>

            <Card className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
              <View className="flex-row justify-between py-1 border-b border-gray-200">
                <Text className="text-xs text-gray-500">{t('booking:summary.clinic')}</Text>
                <Text className="text-xs font-semibold text-gray-900">
                  {(isBangla && clinic.provider.nameBn) || clinic.provider.nameEn || clinic.provider.nameBn}
                </Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-gray-200">
                <Text className="text-xs text-gray-500">{t('booking:summary.service')}</Text>
                <Text className="text-xs font-semibold text-gray-900">
                  {(isBangla && selectedService?.nameBn) || selectedService?.nameEn || selectedService?.nameBn}
                </Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-gray-200">
                <Text className="text-xs text-gray-500">{t('booking:summary.pet')}</Text>
                <Text className="text-xs font-semibold text-gray-900">
                  {pet ? pet.name : isBangla ? 'সাধারণ' : 'General'}
                </Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-gray-200">
                <Text className="text-xs text-gray-500">{t('booking:summary.date')}</Text>
                <Text className="text-xs font-semibold text-gray-900">{visitTime}</Text>
              </View>
              {time.choice?.serialNo != null && (
                <View className="flex-row justify-between py-1 border-b border-gray-200">
                  <Text className="text-xs text-gray-500">{t('booking:summary.serial')}</Text>
                  <Text className="text-xs font-semibold text-primary">
                    #{formatNumber(time.choice.serialNo, locale)}
                  </Text>
                </View>
              )}
              <View className="flex-row justify-between py-1 pt-2">
                <Text className="text-sm font-bold text-gray-900">{t('booking:summary.price')}</Text>
                <Text className="text-sm font-bold text-green-700">{formatCurrency(selectedService?.price ?? 0, locale)}</Text>
              </View>
            </Card>

            {/* Online payment is not in the app yet, so it is not offered */}
            <View className="mt-3 p-3 rounded-xl border border-gray-200 bg-white">
              <Text className="text-sm font-bold text-gray-900">{t('booking:payment.cash')}</Text>
              <Text className="text-xs text-gray-500">{t('booking:payment.cashDesc')}</Text>
            </View>

            <View className="flex-row justify-between pt-4 border-t border-gray-100 mt-4">
              <Button variant="ghost" size="sm" onPress={() => setCurrentStep(4)}>
                ← {t('booking:actions.back')}
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={isSubmitting}
                onPress={handleConfirm}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  t('booking:actions.submit')
                )}
              </Button>
            </View>
          </View>
        )}

        {/* STEP 6: SUCCESS */}
        {currentStep === 6 && bookingResult && (
          <View className="items-center py-6">
            <View className="w-14 h-14 bg-green-100 rounded-full items-center justify-center mb-3">
              <Text className="text-2xl text-green-700">✓</Text>
            </View>
            <Text className="text-base font-bold text-gray-900 mb-1">
              {t('booking:success.title')}
            </Text>
            <Text className="text-xs text-gray-500 text-center px-4 mb-4">
              {t('booking:success.subtitle')}
            </Text>

            <View className="p-4 bg-gray-50 border border-primary/30 rounded-2xl items-center w-full max-w-xs mb-3">
              <Text className="text-[10px] uppercase font-bold text-gray-400 mb-1">
                {t('booking:success.codeLabel')}
              </Text>
              <Text className="text-xl font-mono font-bold text-primary tracking-widest">
                {bookingResult.code}
              </Text>
            </View>

            {bookingResult.serialNo != null && (
              <Text className="text-xs font-semibold text-gray-800 mb-2">
                {t('booking:success.serialNotice', { serial: formatNumber(bookingResult.serialNo, locale) })}
              </Text>
            )}

            <Text className="text-[11px] text-gray-400 text-center px-4 mb-6">
              {t('booking:success.instructions')}
            </Text>

            <Button className="mb-3" onPress={() => router.replace('/bookings' as never)}>
              {t('booking:actions.viewBookings')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onPress={() => router.push(`/clinics/${clinic.location.id}`)}
            >
              {t('booking:actions.backToClinic')}
            </Button>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
