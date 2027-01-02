import React, { useRef } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { evaluateUserMessageGuardrails, removeUnsafeAdvice } from '@pranora/api';
import { formatNumber, useLocale, type Locale } from '@pranora/i18n';
import { AppButton } from '../../components/ui';
import { CircleAlert, Mic, MicOff, Phone, PhoneOff, Siren, Volume2 } from '../../lib/icons';
import type { CallDetails } from '../../lib/voiceCall-api';
import { useTheme } from '../../theme/ThemeProvider';
import { CALL_LIMIT_SECONDS, useVoiceCall, type CallLine } from './useVoiceCall';

const squeeze = (text: string) => text.replace(/\s+/g, '');
/** True when the written chat would have cut something out. Spoken words cannot be taken back. */
const isUnsafe = ({ who, text }: CallLine) =>
  who === 'model' && squeeze(removeUnsafeAdvice(text)) !== squeeze(text);

/** Minutes and seconds, such as 04:07. */
function callClock(seconds: number, locale: Locale): string {
  const two = (n: number) => formatNumber(n, locale, { minimumIntegerDigits: 2 });
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

/** These name the browser on the website. */
const APP_TEXT = ['denied', 'background', 'leftLine'];

/** A voice call with the AI, shown in place of the chat. What was said goes to the chat on closing. */
export function VoiceCallPanel({
  pet,
  onClose,
}: {
  pet: CallDetails['pet'];
  onClose: (lines: CallLine[]) => void;
}) {
  const { t, locale } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const call = useVoiceCall();
  const language = locale === 'en' ? 'en' : 'bn';
  const isWaiting = call.status === 'waiting';
  const isOpen = isWaiting || call.status === 'connecting' || call.status === 'live';
  const lines = call.lines.filter((line) => line.text.trim());
  const isEmergency = lines.some(
    (line) => line.who === 'user' && evaluateUserMessageGuardrails(line.text, language).emergency
  );
  const body = { ...typography.body, color: colors.text };
  const warning = (text: string) => (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: spacing.sm }}>
      <CircleAlert size={20} color={colors.dangerText} />
      <Text style={{ ...body, flex: 1, color: colors.dangerText }}>{text}</Text>
    </View>
  );

  const close = () => {
    call.end();
    onClose(lines);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Above the words, so that it stays in sight while they scroll */}
      {isEmergency && (
        <View
          accessibilityRole="alert"
          style={{
            gap: spacing.md,
            margin: spacing.md,
            marginBottom: 0,
            padding: spacing.md,
            borderRadius: radius.card,
            backgroundColor: colors.emergencySoft,
          }}
        >
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Siren size={20} color={colors.dangerText} />
            <Text style={{ ...typography.h3, flex: 1, color: colors.dangerText }}>
              {t('ai:emergencyDetected')}
            </Text>
          </View>
          <AppButton
            variant="danger"
            title={t('ai:goToMap')}
            onPress={() => {
              close();
              router.push('/emergency' as never);
            }}
          />
        </View>
      )}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
        onContentSizeChange={() =>
          lines.length > 0 && scrollRef.current?.scrollToEnd({ animated: true })
        }
      >
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: spacing.xs,
          }}
        >
          <Text accessibilityRole="header" style={{ ...typography.h2, color: colors.text }}>
            {t('ai:call.title')}
          </Text>
          <Text
            style={{ ...typography.body, color: colors.textMuted, fontVariant: ['tabular-nums'] }}
          >
            {callClock(call.seconds, locale)} / {callClock(CALL_LIMIT_SECONDS, locale)}
          </Text>
        </View>
        <Text accessibilityLiveRegion="polite" style={{ ...typography.h3, color: colors.text }}>
          {isWaiting && call.place > 0
            ? t('ai:call.line.place', { place: formatNumber(call.place, locale) })
            : t(`ai:call.status.${call.status}`)}
        </Text>
        {isWaiting && <Text style={body}>{t('ai:call.app.stay')}</Text>}

        {call.problem &&
          warning(
            t(`ai:call.${APP_TEXT.includes(call.problem) ? 'app' : 'problem'}.${call.problem}`)
          )}
        {call.problem === 'denied' && (
          <AppButton
            variant="outline"
            title={t('calls:app.openSettings')}
            onPress={() => void Linking.openSettings()}
          />
        )}

        {call.status === 'idle'
          ? (['notVet', 'google', 'limits', 'line'] as const).map((key) => (
              <Text key={key} style={body}>
                • {t(`ai:call.before.${key}`)}
              </Text>
            ))
          : lines.map((line) => (
              <View key={line.id} style={{ gap: spacing.xs }}>
                <Text style={{ ...typography.caption, color: colors.accent }}>
                  {t(`ai:call.who.${line.who}`)}
                </Text>
                <Text style={body}>
                  {line.who === 'model' ? removeUnsafeAdvice(line.text) : line.text}
                </Text>
                {isUnsafe(line) && warning(t('ai:call.unsafe'))}
              </View>
            ))}
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.sm,
          padding: spacing.md,
          // Room for the emergency button, which stands out above the bottom bar
          paddingBottom: spacing.xl,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.card,
        }}
      >
        {isOpen ? (
          <>
            <AppButton
              key="end"
              variant="danger"
              title={t(isWaiting ? 'ai:call.line.leave' : 'ai:call.end')}
              leftIcon={<PhoneOff size={20} color="#FFFFFF" />}
              onPress={() => call.end()}
            />
            <AppButton
              key="mute"
              variant="secondary"
              disabled={call.status !== 'live'}
              title={t(call.isMuted ? 'ai:call.unmute' : 'ai:call.mute')}
              leftIcon={
                call.isMuted ? (
                  <MicOff size={20} color={colors.text} />
                ) : (
                  <Mic size={20} color={colors.text} />
                )
              }
              onPress={call.toggleMute}
            />
            <AppButton
              key="speaker"
              variant="secondary"
              disabled={call.status !== 'live'}
              title={t(call.isSpeaker ? 'calls:app.speakerOff' : 'calls:app.speakerOn')}
              leftIcon={<Volume2 size={20} color={colors.text} />}
              onPress={call.toggleSpeaker}
            />
          </>
        ) : (
          <>
            {/* First, where the end button was, so that a double tap does not start a new call */}
            <AppButton key="back" variant="secondary" title={t('ai:call.back')} onPress={close} />
            <AppButton
              key="start"
              title={t(call.status === 'ended' ? 'ai:call.again' : 'ai:call.start')}
              leftIcon={<Phone size={20} color={colors.accentText} />}
              onPress={() => void call.start({ locale: language, pet })}
            />
          </>
        )}
      </View>
    </View>
  );
}
