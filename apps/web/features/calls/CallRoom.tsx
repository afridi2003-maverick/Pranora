'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  Button,
  Card,
  ConfirmModal,
  Mic,
  MicOff,
  PhoneOff,
  Stethoscope,
  SwitchCamera,
  User,
  Video,
  VideoOff,
  type LucideIcon,
} from '@pranora/ui';
import { getCallInfo, type CallInfo, type CallTarget } from '@pranora/api';
import { useToast } from '../../components/ToastProvider';
import { LoadGate } from '../../components/LoadGate';
import { changeDemoBooking, changeDemoConsult } from '../../lib/demoWork';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { formatDateTime } from '../../lib/booking';
import { useCallRoom } from './useCallRoom';

// Only the vet needs it
const CallPrescription = dynamic(() =>
  import('./CallPrescription').then((module) => module.CallPrescription)
);

interface CallRoomProps {
  target: CallTarget;
  /** Goes back to where the call was opened from. */
  onBack: () => void;
}

function StreamVideo({
  stream,
  muted = false,
  className,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />;
}

function CallTimer({ since }: { since: number }) {
  const { t, locale } = useLocale();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const two = (n: number) => formatNumber(n, locale).padStart(2, formatNumber(0, locale));
  return (
    <span className="font-semibold tabular-nums">
      <span className="sr-only">{t('calls:room.duration')} </span>
      {two(Math.floor(seconds / 60))}:{two(seconds % 60)}
    </span>
  );
}

function RoundButton({
  Icon,
  label,
  onClick,
  tone = 'plain',
}: {
  Icon: LucideIcon;
  label: string;
  onClick: () => void;
  tone?: 'plain' | 'off' | 'leave';
}) {
  const tones = {
    plain: 'bg-app-elevated text-content-primary border-stroke-medium hover:bg-app-tinted',
    off: 'bg-btn-primary text-btn-primary-text border-transparent',
    leave: 'bg-emergency-600 text-white border-transparent hover:bg-emergency-700',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-20 cursor-pointer flex-col items-center gap-1.5 rounded-xl text-center text-xs text-content-secondary focus:outline-none"
    >
      <span
        className={`flex h-14 w-14 items-center justify-center rounded-full border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-stroke-focus ${tones[tone]}`}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      {label}
    </button>
  );
}

/** A real audio or video call between a pet owner and a vet. */
export function CallRoom({ target, onBack }: CallRoomProps) {
  const { t, isBangla } = useLocale();
  const { showToast } = useToast();
  const { roles } = useSession();
  const key = 'consultationId' in target ? target.consultationId : target.bookingId;

  const [info, setInfo, loadState] = useLiveData<CallInfo | null>(
    (client) =>
      getCallInfo(client, target).catch((err: { code?: string }) => {
        // Not theirs, or the address is not a real call
        if (err.code === '42501' || err.code === '22P02') return null;
        throw err;
      }),
    {
      empty: null,
      sample: () => ({
        role: roles.some((r) => r.role === 'vet') ? 'vet' : 'owner',
        callType: 'video',
        scheduledAt: new Date().toISOString(),
        ownerName: isBangla ? 'ডেমো মালিক' : 'Demo owner',
        vetNameBn: 'ডা. সুমাইয়া আক্তার',
        vetNameEn: 'Dr. Sumaiya Akter',
        petName: isBangla ? 'মতি' : 'Moti',
        state: 'open',
      }),
      deps: [key],
    }
  );
  const call = useCallRoom(target, info);
  const { supabase, isLive } = useSession();
  const [canFlip, setCanFlip] = useState(false);
  const [askFinish, setAskFinish] = useState(false);
  const [finishing, setFinishing] = useState(false);
  /** Stays true after leaving, so a dropped call does not lose a half-written prescription. */
  const [wasLive, setWasLive] = useState(false);
  const [hasPrescription, setHasPrescription] = useState(false);

  useEffect(() => {
    if (call.phase === 'live') setWasLive(true);
  }, [call.phase]);

  const targetRef = useRef(target);
  targetRef.current = target;

  // The door opens with the clock, so someone who came early need not reload.
  // It also shows when the other person is in the room, for someone who missed the notice.
  const outside = call.phase !== 'live' && call.phase !== 'joining' && call.phase !== 'finished';
  const watchDoor = isLive && outside && !!info && info.state !== 'over';
  useEffect(() => {
    if (!watchDoor) return;
    let current = true;
    const look = () =>
      getCallInfo(supabase, targetRef.current).then(
        (latest) => current && setInfo(latest),
        () => {}
      );
    look();
    const timer = setInterval(look, 20_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [watchDoor, supabase, setInfo]);

  // Only phones and tablets have a front and a back camera to switch between
  useEffect(() => {
    if (!call.hasCamera || !window.matchMedia('(pointer: coarse)').matches) {
      setCanFlip(false);
      return;
    }
    navigator.mediaDevices
      .enumerateDevices()
      .then((all) => setCanFlip(all.filter((d) => d.kind === 'videoinput').length > 1))
      .catch(() => setCanFlip(false));
  }, [call.hasCamera]);

  const inCall = call.phase === 'live' || call.phase === 'joining';
  const otherWaiting = watchDoor && info?.state === 'open' && info.otherWaiting;

  // Keep the phone's screen on during a call
  useEffect(() => {
    if (!inCall || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const hold = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (got) => {
          if (done) void got.release();
          else lock = got;
        },
        () => {}
      );
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [inCall]);

  const handleFinish = async () => {
    setFinishing(true);
    try {
      await call.finish();
      if (!isLive) {
        if ('consultationId' in target) changeDemoConsult(key, { status: 'completed' });
        else changeDemoBooking(key, { status: 'completed' });
      }
    } catch (err) {
      console.error('[call] finish', err);
      showToast({ type: 'warning', message: t('common:load.actionFailed') });
    } finally {
      setFinishing(false);
      setAskFinish(false);
    }
  };

  const vetName =
    (isBangla ? info?.vetNameBn : info?.vetNameEn) ?? info?.vetNameEn ?? info?.vetNameBn;
  const peerName =
    (info?.role === 'vet' ? info.ownerName : vetName) || t('booking:consult.callName');
  const isVideo = info?.callType === 'video';
  const kind = t(isVideo ? 'calls:room.titleVideo' : 'calls:room.titleAudio');
  const isWriting =
    info?.role === 'vet' && wasLive && (call.phase !== 'finished' || hasPrescription);
  const PeerIcon = info?.role === 'vet' ? User : Stethoscope;
  const showRemoteVideo =
    call.link !== 'waiting' && call.peerMedia.camera && !!call.remoteStream && isVideo;

  const linkText =
    call.phase === 'joining'
      ? t('calls:room.joining')
      : call.isDemo
        ? t('calls:room.demo')
        : t(`calls:room.${call.link}`, { name: peerName });

  const doorText =
    info?.state === 'early'
      ? t('calls:room.early')
      : info?.state === 'over'
        ? t('calls:room.over')
        : info?.state === 'not_confirmed'
          ? t('calls:room.notConfirmed')
          : t(isVideo ? 'calls:room.needVideo' : 'calls:room.needAudio');

  return (
    <LoadGate state={loadState}>
      {!info ? (
        <Card className="mx-auto max-w-4xl space-y-4 p-8 text-center">
          <h1 className="text-xl font-bold text-content-primary">{t('calls:room.notFound')}</h1>
          <Button variant="secondary" onClick={onBack}>
            {t('calls:room.back')}
          </Button>
        </Card>
      ) : (
        <div className={isWriting ? 'grid items-start gap-6 lg:grid-cols-2' : 'mx-auto max-w-4xl'}>
          <div className={`min-w-0 space-y-4 ${isWriting ? 'lg:sticky lg:top-24' : ''}`}>
            <div>
              <h1 className="break-words text-2xl font-bold text-content-primary">
                {t('calls:room.titleWith', { kind, name: peerName })}
              </h1>
              <p className="text-sm text-content-secondary">
                {[
                  info.petName && t('calls:room.pet', { name: info.petName }),
                  info.scheduledAt &&
                    t('calls:room.time', { time: formatDateTime(info.scheduledAt, isBangla) }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            {call.error && (
              <p
                role="alert"
                className="rounded-xl border border-danger-line bg-danger-soft p-4 text-sm text-danger"
              >
                {t(`calls:room.error.${call.error}`)}
              </p>
            )}

            {otherWaiting && (
              <p
                role="status"
                className="rounded-xl border border-stroke-active bg-app-tinted p-4 font-semibold text-content-primary"
              >
                {t('calls:room.otherWaiting', { name: peerName })}
              </p>
            )}

            <Card padding="none" className="overflow-hidden border-stroke-subtle">
              {inCall ? (
                <>
                  <div className="relative flex h-[45vh] min-h-[260px] sm:h-[56vh] sm:min-h-[320px] items-center justify-center bg-app-elevated">
                    {/* Always mounted: it also plays the other person's voice */}
                    <StreamVideo
                      stream={call.remoteStream}
                      className={
                        showRemoteVideo
                          ? 'absolute inset-0 h-full w-full object-contain'
                          : 'sr-only'
                      }
                    />
                    {!showRemoteVideo && (
                      <div className="space-y-3 p-6 text-center">
                        <span className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-app-tinted text-accent">
                          <PeerIcon className="h-10 w-10" aria-hidden="true" />
                        </span>
                        <p className="text-lg font-semibold text-content-primary">{peerName}</p>
                      </div>
                    )}

                    <div className="absolute inset-x-3 top-3 flex flex-wrap items-start gap-2 text-sm text-content-primary">
                      <p role="status" className="rounded-2xl bg-app-card px-3 py-1.5">
                        {linkText}
                        {call.phase === 'live' && call.link === 'waiting' && !call.isDemo && (
                          <span className="block text-content-secondary">
                            {t('calls:room.waitingHint')}
                          </span>
                        )}
                      </p>
                      {call.connectedAt && (
                        <p className="rounded-2xl bg-app-card px-3 py-1.5">
                          <CallTimer since={call.connectedAt} />
                        </p>
                      )}
                      {call.link === 'connected' && !call.peerMedia.mic && (
                        <p className="rounded-2xl bg-app-card px-3 py-1.5">
                          {t('calls:room.peerMuted', { name: peerName })}
                        </p>
                      )}
                      {call.link === 'connected' && isVideo && !call.peerMedia.camera && (
                        <p className="rounded-2xl bg-app-card px-3 py-1.5">
                          {t('calls:room.peerCameraOff', { name: peerName })}
                        </p>
                      )}
                      {call.phase === 'live' && isVideo && !call.hasCamera && (
                        <p className="rounded-2xl bg-app-card px-3 py-1.5">
                          {t('calls:room.noCamera')}
                        </p>
                      )}
                    </div>

                    {call.hasCamera && (
                      <div className="absolute bottom-3 right-3 h-28 w-24 overflow-hidden rounded-xl border border-stroke-medium bg-app-card sm:h-32 sm:w-44">
                        {call.camera ? (
                          <StreamVideo
                            stream={call.localStream}
                            muted
                            className={`h-full w-full object-cover ${call.facing === 'user' ? '-scale-x-100' : ''}`}
                          />
                        ) : (
                          <span className="flex h-full items-center justify-center text-content-secondary">
                            <VideoOff className="h-6 w-6" aria-hidden="true" />
                          </span>
                        )}
                        <span className="absolute bottom-1 left-1 rounded-md bg-app-card px-1.5 text-xs text-content-primary">
                          {t('calls:room.you')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label={t('calls:room.controls')}
                    className="flex flex-wrap items-start justify-center gap-2 p-4"
                  >
                    {call.phase === 'live' && (
                      <>
                        <RoundButton
                          Icon={call.mic ? Mic : MicOff}
                          label={t(call.mic ? 'calls:room.mute' : 'calls:room.unmute')}
                          tone={call.mic ? 'plain' : 'off'}
                          onClick={call.toggleMic}
                        />
                        {call.hasCamera && (
                          <RoundButton
                            Icon={call.camera ? Video : VideoOff}
                            label={t(call.camera ? 'calls:room.cameraOff' : 'calls:room.cameraOn')}
                            tone={call.camera ? 'plain' : 'off'}
                            onClick={call.toggleCamera}
                          />
                        )}
                        {canFlip && call.camera && (
                          <RoundButton
                            Icon={SwitchCamera}
                            label={t('calls:room.flip')}
                            onClick={() => {
                              call
                                .flipCamera()
                                .catch(() =>
                                  showToast({
                                    type: 'warning',
                                    message: t('calls:room.error.busy'),
                                  })
                                );
                            }}
                          />
                        )}
                      </>
                    )}
                    <RoundButton
                      Icon={PhoneOff}
                      label={t('calls:room.leave')}
                      tone="leave"
                      onClick={call.leave}
                    />
                  </div>
                  {info.role === 'vet' && (call.connectedAt || call.isDemo) && (
                    <div className="flex justify-center px-4 pb-4">
                      <Button variant="secondary" onClick={() => setAskFinish(true)}>
                        {t('calls:room.finish')}
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4 p-8 text-center">
                  <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-app-tinted text-accent">
                    {isVideo ? (
                      <Video className="h-9 w-9" aria-hidden="true" />
                    ) : (
                      <Mic className="h-9 w-9" aria-hidden="true" />
                    )}
                  </span>
                  <p role="status" className="text-base text-content-primary">
                    {call.phase === 'ready' ? doorText : t(`calls:room.${call.phase}`)}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {call.phase !== 'finished' && info.state === 'open' && (
                      <Button size="lg" onClick={call.join}>
                        {t(call.phase === 'ready' ? 'calls:room.join' : 'calls:room.joinAgain')}
                      </Button>
                    )}
                    <Button size="lg" variant="ghost" onClick={onBack}>
                      {t('calls:room.back')}
                    </Button>
                  </div>
                </div>
              )}
            </Card>

            <ConfirmModal
              isOpen={askFinish}
              onClose={() => setAskFinish(false)}
              onConfirm={handleFinish}
              title={t('calls:room.finishTitle')}
              message={[
                info.role === 'vet' &&
                  !hasPrescription &&
                  t('dash-work:doctor.callPrescription.finishNoRx'),
                t('calls:room.finishText'),
              ]
                .filter(Boolean)
                .join(' ')}
              confirmLabel={t('calls:room.finish')}
              cancelLabel={t('calls:room.keep')}
              variant="primary"
              loading={finishing}
            />
          </div>
          {isWriting && (
            <CallPrescription target={target} onIssued={() => setHasPrescription(true)} />
          )}
        </div>
      )}
    </LoadGate>
  );
}
