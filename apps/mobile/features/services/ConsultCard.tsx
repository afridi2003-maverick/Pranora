import React from 'react';
import { Text, View } from 'react-native';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { canCancelConsult, consultStatusKey, canJoinVisitCall, needsConsultAdvance, type OnlineConsultation } from '@pranora/api';
import { AppCard } from '../../components/ui';
import { formatVisitTime } from '../../lib/booking';
import { useTheme } from '../../theme/ThemeProvider';
import { JoinCallButton } from '../calls/JoinCallButton';
import { Btn, StatusTag } from '../payments/kit';

interface ConsultCardProps {
  consult: OnlineConsultation;
  now: number;
  /** Opens the payment page. Left out while online payment is off. */
  onPay?: () => void;
  isPaying: boolean;
  onCancel: () => void;
}

/** One of the owner's consultations, with the next thing to do: wait for the vet, join, or cancel. */
export function ConsultCard({ consult, now, onPay, isPaying, onCancel }: ConsultCardProps) {
  const { t, locale, isBangla } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const vetName = (!isBangla && consult.vetNameEn) || consult.vetName;
  const fee = formatCurrency(consult.feeBdt, locale);
  const isConfirmed = consult.status === 'confirmed' || consult.status === 'in_call';
  const canJoin =
    isConfirmed &&
    canJoinVisitCall({ type: 'online', status: 'confirmed', startsAt: consult.scheduledAt }, now);
  const isUpcoming = new Date(consult.scheduledAt).getTime() > now;
  const body = { ...typography.body, color: colors.text };
  const muted = { ...typography.body, color: colors.textMuted };

  return (
    <AppCard style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.md }}>
        <Text style={{ ...body, flex: 1, fontWeight: '700' }}>{vetName || t('booking:consult.callName')}</Text>
        <StatusTag status={consult.status} label={t(`dash-work:doctor.consultStatus.${consultStatusKey(consult)}`)} />
      </View>
      <Text style={body}>{formatVisitTime(consult.scheduledAt, locale)}</Text>
      <Text style={muted}>
        {[
          t(consult.callMode === 'video' ? 'calls:room.titleVideo' : 'calls:room.titleAudio'),
          consult.petName,
          fee,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <Text style={muted}>{consult.chiefComplaint}</Text>
      {consult.status === 'pending_payment' && !needsConsultAdvance(consult) && (
        <Text style={body}>
          {t(`booking:consult.${isUpcoming ? 'awaitingVet' : 'noAnswer'}`, { amount: fee })}
        </Text>
      )}
      {needsConsultAdvance(consult) && isUpcoming && (
        <>
          <Text style={body}>
            {t(`booking:consult.${onPay ? 'awaitingPayment' : 'payOff'}`, { amount: fee })}
          </Text>
          {onPay && (
            <Btn
              kind="primary"
              label={t('booking:consult.payNow', { amount: fee })}
              disabled={isPaying}
              onPress={onPay}
            />
          )}
        </>
      )}
      {isConfirmed && consult.paymentStatus === 'pending' && (
        <Text style={body}>{t('booking:consult.payVet', { amount: fee })}</Text>
      )}
      {canJoin && <JoinCallButton kind="consult" id={consult.id} who={vetName} />}
      {isConfirmed && !canJoin && isUpcoming && <Text style={muted}>{t('calls:room.early')}</Text>}
      {canCancelConsult(consult, now) && (
        <Btn kind="secondary" label={t('booking:consult.cancel')} onPress={onCancel} />
      )}
    </AppCard>
  );
}
