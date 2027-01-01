import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatCurrency, useLocale } from '@pranora/i18n';
import {
  cancelOnlineConsultation,
  createOnlineConsultation,
  getMyOnlineConsultations,
  getOnlineSlots,
  listOnlineConsultVets,
  needsConsultAdvance,
  type OnlineConsultation,
  type OnlineSlot,
  type OnlineVetOption,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppButton, AppCard, AppScreen, AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useNow } from '../../hooks/useNow';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { formatVisitDay, formatVisitHour, toDhakaDate } from '../../lib/booking';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';
import { Btn, Dialog, Notice, Txt } from '../payments/kit';
import { ConsultCard } from './ConsultCard';

/** Books an online consultation, and lists the ones already booked, which can be cancelled here. */
export function OnlineConsultScreen() {
  const { t, locale, isBangla } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();
  const router = useRouter();
  const now = useNow();
  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets();
  const [vets, vetsState] = useLiveData<OnlineVetOption[]>(listOnlineConsultVets, { empty: [], sample: [] });
  const [consults, consultsState] = useLiveData<OnlineConsultation[]>(getMyOnlineConsultations, {
    empty: [],
    sample: [],
  });

  const payment = useOnlinePayment(consultsState.refresh);

  const [vetId, setVetId] = useState('');
  const [problem, setProblem] = useState('');
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [chosenTime, setChosenTime] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState<OnlineConsultation | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const vet = vets.find((v) => v.vetId === vetId) ?? vets[0];
  // Only the times the vet has opened for online visits
  const [slots, slotsState] = useLiveData<OnlineSlot[]>(
    async (client) => (vet ? getOnlineSlots(client, vet.vetId) : []),
    { empty: [], sample: [], deps: [vet?.vetId] }
  );
  // Bangladesh time, whatever the phone is set to
  const open = slots.filter((slot) => slot.isAvailable).map((slot) => Date.parse(slot.startsAt)).filter((at) => at > now);
  const days = [...new Set(open.map((at) => toDhakaDate(at)))];
  const day = chosenDay && days.includes(chosenDay) ? chosenDay : days[0];
  const times = open.filter((at) => toDhakaDate(at) === day);
  const time = chosenTime !== null && times.includes(chosenTime) ? chosenTime : null;

  const pay = async (consult: OnlineConsultation, failed: string) => {
    setBusy(true);
    try {
      await payment.pay({ consultationId: consult.id });
    } catch {
      setNotice(t(failed));
    } finally {
      setBusy(false);
    }
  };

  const book = async () => {
    if (!vet || !selectedPet || time === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const made: OnlineConsultation[] = [];
    const result = await consultsState.save(async (client) => {
      const created = await createOnlineConsultation(client, {
        vetId: vet.vetId,
        petId: selectedPet.id,
        callMode: 'video',
        chiefComplaint: problem.trim(),
        scheduledAt: new Date(time).toISOString(),
        feeBdt: vet.feeBdt,
      });
      made.push(created);
    });
    setBusy(false);
    // The chosen time is taken now, by this request or by someone else's
    void slotsState.refresh();
    const [created] = made;
    if (result.error || !created) {
      setError(result.error ?? t('common:load.actionFailed'));
      return;
    }
    setProblem('');
    setChosenTime(null);
    // The vet sees the request once the fee is paid
    if (needsConsultAdvance(created)) await pay(created, 'booking:consult.savedPayFailed');
    else setNotice(t('booking:consult.requested'));
  };

  const cancel = async (consult: OnlineConsultation) => {
    let refund = false;
    setCancelling(true);
    setNotice(null);
    const result = await consultsState.save(
      async (client) => {
        refund = await cancelOnlineConsultation(client, consult.id);
      },
      () => t('booking:consult.cancelFailed')
    );
    setCancelling(false);
    setAsking(null);
    setNotice(result.error ?? t(`booking:consult.${refund ? 'refundAsked' : 'cancelled'}`));
  };

  const heading = { ...typography.h3, color: colors.text };
  const label = { ...typography.body, fontWeight: '700' as const, color: colors.text };
  const muted = { ...typography.body, color: colors.textMuted };
  const ready = Boolean(vet && selectedPet && time !== null && problem.trim().length >= 5);

  return (
    <AppScreen refreshing={consultsState.refreshing} onRefresh={consultsState.refresh}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ ...typography.h2, color: colors.text }}>
          {t('services:onlineConsult.title')}
        </Text>
        <Text style={muted}>{t('services:onlineConsult.subtitle')}</Text>
      </View>

      <AppCard style={{ gap: spacing.md }}>
        <Text style={heading}>{t('services:onlineConsult.selectVet')}</Text>
        <LoadGate state={vetsState}>
          {vets.length === 0 && <Text style={muted}>{t('booking:consult.noVets')}</Text>}
          {vets.map((option) => {
            const isSelected = option.vetId === vet?.vetId;
            const specialty = isBangla ? option.specialtyBn : option.specialtyEn;
            return (
              <Pressable
                key={option.vetId}
                onPress={() => setVetId(option.vetId)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                style={{
                  minHeight: 48,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: isSelected ? colors.accent : colors.borderStrong,
                  backgroundColor: isSelected ? colors.accentSoft : colors.card,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={label}>{isBangla ? option.nameBn : option.nameEn}</Text>
                  {!!specialty && <Text style={muted}>{specialty}</Text>}
                </View>
                <Text style={label}>{formatCurrency(option.feeBdt, locale)}</Text>
              </Pressable>
            );
          })}
        </LoadGate>
      </AppCard>

      {vetsState.status === 'ready' && vets.length > 0 && (
        <AppCard style={{ gap: spacing.md }}>
          <Text style={label}>{t('booking:selectPet')}</Text>
          <LoadGate state={petsState}>
            {pets.length === 0 ? (
              <>
                <Text style={muted}>{t('pets:needPet.message')}</Text>
                <AppButton
                  variant="outline"
                  title={t('pets:needPet.action')}
                  onPress={() => router.navigate('/pets' as never)}
                />
              </>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {pets.map((pet) => (
                  <ChoiceChip
                    key={pet.id}
                    label={pet.name}
                    isSelected={pet.id === selectedPet?.id}
                    onPress={() => setSelectedPet(pet)}
                  />
                ))}
              </View>
            )}
          </LoadGate>

          <Text style={label}>{t('booking:consult.when')}</Text>
          <Text style={muted}>{t('booking:consult.whenHint')}</Text>
          <LoadGate state={slotsState}>
          {days.length === 0 && <Text style={muted}>{t('booking:consult.noTimes')}</Text>}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {days.map((id) => (
              <ChoiceChip
                key={id}
                label={formatVisitDay(`${id}T12:00:00+06:00`, locale)}
                isSelected={id === day}
                onPress={() => {
                  setChosenDay(id);
                  setChosenTime(null);
                }}
              />
            ))}
          </ScrollView>
          <ScrollView
            key={day}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {times.map((at) => (
              <ChoiceChip
                key={at}
                label={formatVisitHour(new Date(at).toISOString(), locale)}
                isSelected={at === time}
                onPress={() => setChosenTime(at)}
              />
            ))}
          </ScrollView>
          </LoadGate>

          <AppTextField
            label={t('services:onlineConsult.symptoms')}
            placeholder={t('services:onlineConsult.symptomsPlaceholder')}
            value={problem}
            onChangeText={setProblem}
            maxLength={1000}
            multiline
          />
          {error && (
            <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
              {error}
            </Text>
          )}
          {!ready && <Text style={muted}>{t('booking:consult.fillAll')}</Text>}
          <Text style={muted}>
            {t(`booking:consult.${payment.isOff ? 'payOff' : 'advanceHint'}`)}
          </Text>
          <AppButton
            title={t('booking:consult.payAndRequest', { amount: formatCurrency(vet?.feeBdt ?? 0, locale) })}
            loading={busy}
            disabled={!ready || payment.isOff}
            onPress={() => void book()}
          />
        </AppCard>
      )}

      <Notice text={notice} />
      <Text accessibilityRole="header" style={heading}>
        {t('services:onlineConsult.myConsultations')}
      </Text>
      <LoadGate state={consultsState}>
        {consults.length === 0 && <Text style={muted}>{t('booking:consult.empty')}</Text>}
        {consults.map((consult) => (
          <ConsultCard
            key={consult.id}
            consult={consult}
            now={now}
            onPay={
              payment.available ? () => void pay(consult, 'booking:online.startFailed') : undefined
            }
            isPaying={busy}
            onCancel={() => setAsking(consult)}
          />
        ))}
      </LoadGate>
      <AppButton
        variant="outline"
        title={t('booking:consult.history')}
        onPress={() => router.navigate('/calls/history' as never)}
      />

      {asking && (
        <Dialog title={t('booking:consult.cancelTitle')} onClose={() => !cancelling && setAsking(null)}>
          <Txt>{t(`booking:consult.${asking.paymentStatus === 'paid' ? 'cancelPaid' : 'cancelText'}`)}</Txt>
          <Btn
            kind="danger"
            label={t('booking:consult.cancel')}
            disabled={cancelling}
            onPress={() => void cancel(asking)}
          />
          <Btn
            kind="secondary"
            label={t('booking:consult.keep')}
            disabled={cancelling}
            onPress={() => setAsking(null)}
          />
        </Dialog>
      )}
    </AppScreen>
  );
}
