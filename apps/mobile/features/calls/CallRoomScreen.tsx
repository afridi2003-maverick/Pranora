import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RTCView } from 'react-native-webrtc';
import { useLocale } from '@pranora/i18n';
import { getCallInfo, type CallInfo, type CallTarget } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppBottomSheet, AppButton, AppCard, AppScreen, AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { formatVisitTime } from '../../lib/booking';
import {
  Mic,
  MicOff,
  PhoneOff,
  Stethoscope,
  SwitchCamera,
  User,
  Video,
  VideoOff,
  Volume2,
} from '../../lib/icons';
import { useTheme } from '../../theme/ThemeProvider';
import { CallButton } from './CallButton';
import { CallTimer } from './CallTimer';
import { useCallRoom } from './useCallRoom';

/** A real audio or video call between a pet owner and a vet. */
export function CallRoomScreen({ target }: { target: CallTarget }) {
  const { t, locale, isBangla } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();
  const { supabase } = useSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const key = 'consultationId' in target ? target.consultationId : target.bookingId;

  const [loaded, state] = useLiveData<CallInfo | null>(
    (client) =>
      getCallInfo(client, target).catch((err: { code?: string }) => {
        // Not theirs, or the address is not a real call
        if (err.code === '42501' || err.code === '22P02') return null;
        throw err;
      }),
    { empty: null, sample: null, deps: [key] }
  );
  const [fresh, setFresh] = useState<CallInfo | null>(null);
  const info = fresh ?? loaded;
  const call = useCallRoom(target, info);
  const [askFinish, setAskFinish] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishFailed, setFinishFailed] = useState(false);

  const targetRef = useRef(target);
  targetRef.current = target;

  // The door opens with the clock, so someone who came early need not reload.
  // It also shows when the other person is in the room, for someone who missed the notice.
  const outside = call.phase !== 'live' && call.phase !== 'joining' && call.phase !== 'finished';
  const watchDoor = outside && !!info && info.state !== 'over';
  useEffect(() => {
    if (!watchDoor || !supabase) return undefined;
    let current = true;
    const look = () =>
      getCallInfo(supabase, targetRef.current).then(
        (latest) => current && setFresh(latest),
        () => undefined
      );
    void look();
    const timer = setInterval(look, 20_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [watchDoor, supabase]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/online-consult' as never);
  };

  const finish = async () => {
    setFinishing(true);
    setFinishFailed(false);
    try {
      await call.finish();
      setAskFinish(false);
    } catch {
      setFinishFailed(true);
    } finally {
      setFinishing(false);
    }
  };

  if (!info) {
    return (
      <LoadGate state={state}>
        <AppScreen>
          <AppStateView
            icon="video"
            title={t('calls:room.notFound')}
            actionTitle={t('calls:room.back')}
            onAction={goBack}
          />
        </AppScreen>
      </LoadGate>
    );
  }

  const vetName = (isBangla ? info.vetNameBn : info.vetNameEn) ?? info.vetNameEn ?? info.vetNameBn;
  const peerName = (info.role === 'vet' ? info.ownerName : vetName) || t('booking:consult.callName');
  const isVideo = info.callType === 'video';
  const PeerIcon = info.role === 'vet' ? User : Stethoscope;
  const inCall = call.phase === 'live' || call.phase === 'joining';
  const isConnected = call.link === 'connected';

  if (!inCall) {
    const doorText = {
      early: t('calls:room.early'),
      over: t('calls:room.over'),
      not_confirmed: t('calls:room.notConfirmed'),
      open: t(isVideo ? 'calls:app.needVideo' : 'calls:app.needAudio'),
    }[info.state];
    const phaseText = {
      ready: doorText,
      left: t('calls:room.left'),
      finished: t('calls:room.finished'),
      replaced: t('calls:app.replaced'),
    }[call.phase as 'ready' | 'left' | 'finished' | 'replaced'];
    const RoomIcon = isVideo ? Video : Mic;

    return (
      <AppScreen>
        <Text accessibilityRole="header" style={{ ...typography.h2, color: colors.text }}>
          {t('calls:room.titleWith', {
            kind: t(isVideo ? 'calls:room.titleVideo' : 'calls:room.titleAudio'),
            name: peerName,
          })}
        </Text>
        <Text style={{ ...typography.body, color: colors.textMuted }}>
          {[
            info.petName && t('calls:room.pet', { name: info.petName }),
            info.scheduledAt && t('calls:room.time', { time: formatVisitTime(info.scheduledAt, locale) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {call.error && (
          <View
            accessibilityRole="alert"
            style={{ gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.emergencySoft }}
          >
            <Text style={{ ...typography.body, color: colors.text }}>
              {t(
                call.error === 'denied' || call.error === 'noDevice'
                  ? `calls:app.error.${call.error}`
                  : `calls:room.error.${call.error}`
              )}
            </Text>
            {call.error === 'denied' && (
              <AppButton
                title={t('calls:app.openSettings')}
                variant="outline"
                onPress={() => void Linking.openSettings().catch(() => undefined)}
              />
            )}
          </View>
        )}
        <AppCard style={{ alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxl }}>
          <View style={[styles.avatar, { backgroundColor: colors.accentSoft }]}>
            <RoomIcon size={36} color={colors.accent} />
          </View>
          {watchDoor && info.state === 'open' && info.otherWaiting && (
            <Text
              accessibilityLiveRegion="polite"
              style={{ ...typography.h3, textAlign: 'center', color: colors.text }}
            >
              {t('calls:room.otherWaiting', { name: peerName })}
            </Text>
          )}
          <Text accessibilityLiveRegion="polite" style={{ fontSize: 16, lineHeight: 24, textAlign: 'center', color: colors.text }}>
            {phaseText}
          </Text>
          {call.phase !== 'finished' && info.state === 'open' && (
            <AppButton
              fullWidth
              title={t(call.phase === 'ready' ? 'calls:room.join' : 'calls:room.joinAgain')}
              onPress={() => void call.join()}
            />
          )}
          <AppButton fullWidth variant="ghost" title={t('calls:room.back')} onPress={goBack} />
        </AppCard>
      </AppScreen>
    );
  }

  const showPeer = isVideo && call.remote && call.peerMedia.camera && call.link !== 'waiting';
  const pill = [styles.pill, { backgroundColor: colors.card }];
  const pillText = { ...typography.body, color: colors.text };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.stage, { backgroundColor: colors.elevated }]}>
        {showPeer && call.remote ? (
          <View
            accessible
            accessibilityLabel={t('calls:app.peerVideo', { name: peerName })}
            style={StyleSheet.absoluteFill}
          >
            <RTCView key={call.remote.key} streamURL={call.remote.url} objectFit="contain" style={styles.fill} />
          </View>
        ) : (
          <View style={{ alignItems: 'center', gap: spacing.md }}>
            <View style={[styles.avatar, { backgroundColor: colors.accentSoft }]}>
              <PeerIcon size={40} color={colors.accent} />
            </View>
            <Text style={{ ...typography.h2, color: colors.text, textAlign: 'center' }}>{peerName}</Text>
          </View>
        )}

        <View style={styles.notes} pointerEvents="none">
          <View accessibilityLiveRegion="polite" style={pill}>
            <Text style={pillText}>
              {call.phase === 'joining'
                ? t('calls:room.joining')
                : t(`calls:room.${call.link}`, { name: peerName })}
            </Text>
            {call.phase === 'live' && call.link === 'waiting' && (
              <Text style={{ ...typography.caption, color: colors.textMuted }}>{t('calls:app.waitingHint')}</Text>
            )}
          </View>
          {call.connectedAt && (
            <View style={pill}>
              <CallTimer since={call.connectedAt} style={pillText} />
            </View>
          )}
          {isConnected && !call.peerMedia.mic && (
            <View style={pill}>
              <Text style={pillText}>{t('calls:room.peerMuted', { name: peerName })}</Text>
            </View>
          )}
          {isConnected && isVideo && !call.peerMedia.camera && (
            <View style={pill}>
              <Text style={pillText}>{t('calls:room.peerCameraOff', { name: peerName })}</Text>
            </View>
          )}
        </View>

        {call.localUrl && (
          <View
            accessible
            accessibilityLabel={t('calls:app.ownVideo')}
            style={[styles.self, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}
          >
            {call.camera ? (
              <RTCView
                streamURL={call.localUrl}
                mirror={call.facing === 'user'}
                objectFit="cover"
                zOrder={1}
                style={styles.fill}
              />
            ) : (
              <VideoOff size={24} color={colors.textMuted} />
            )}
          </View>
        )}
      </View>

      <View style={{ gap: spacing.md, padding: spacing.md, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
        <View accessibilityLabel={t('calls:room.controls')} style={styles.controls}>
          {call.phase === 'live' && (
            <>
              <CallButton
                Icon={call.mic ? Mic : MicOff}
                label={t(call.mic ? 'calls:room.mute' : 'calls:room.unmute')}
                tone={call.mic ? 'plain' : 'on'}
                onPress={call.toggleMic}
              />
              <CallButton
                Icon={Volume2}
                label={t(call.speaker ? 'calls:app.speakerOff' : 'calls:app.speakerOn')}
                tone={call.speaker ? 'on' : 'plain'}
                onPress={call.toggleSpeaker}
              />
              {isVideo && (
                <CallButton
                  Icon={call.camera ? Video : VideoOff}
                  label={t(call.camera ? 'calls:room.cameraOff' : 'calls:room.cameraOn')}
                  tone={call.camera ? 'plain' : 'on'}
                  onPress={call.toggleCamera}
                />
              )}
              {isVideo && call.camera && (
                <CallButton Icon={SwitchCamera} label={t('calls:room.flip')} onPress={call.flipCamera} />
              )}
            </>
          )}
          <CallButton Icon={PhoneOff} label={t('calls:room.leave')} tone="leave" onPress={call.leave} />
        </View>
        {info.role === 'vet' && call.connectedAt && (
          <AppButton variant="secondary" title={t('calls:room.finish')} onPress={() => setAskFinish(true)} />
        )}
      </View>

      <AppBottomSheet visible={askFinish} onClose={() => setAskFinish(false)} title={t('calls:room.finishTitle')}>
        <Text style={{ ...typography.body, color: colors.text }}>{t('calls:room.finishText')}</Text>
        {finishFailed && (
          <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
            {t('common:load.actionFailed')}
          </Text>
        )}
        <AppButton loading={finishing} title={t('calls:room.finish')} onPress={() => void finish()} />
        <AppButton variant="ghost" title={t('calls:room.keep')} onPress={() => setAskFinish(false)} />
      </AppBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  notes: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, maxWidth: '100%' },
  self: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 104,
    height: 148,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
});
