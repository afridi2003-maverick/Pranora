'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { evaluateUserMessageGuardrails, removeUnsafeAdvice, type PetContextInfo } from '@pranora/api';
import { formatNumber, useLocale } from '@pranora/i18n';
import { AlertCircle, Button, Mic, MicOff, Phone, PhoneOff, Siren } from '@pranora/ui';
import { callClock, isUnsafe } from './callText';
import { CALL_LIMIT_SECONDS, useVoiceCall, type CallLine } from './useVoiceCall';

/** A voice call with the AI, shown in place of the chat. What was said goes to the chat on closing. */
export function VoiceCallPanel({
  pet,
  onClose,
}: {
  /** Only when the owner shares it. */
  pet: PetContextInfo | null;
  onClose: (lines: CallLine[]) => void;
}) {
  const { t, locale } = useLocale();
  const language = locale === 'en' ? 'en' : 'bn';
  const audioRef = useRef<HTMLAudioElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const call = useVoiceCall(audioRef, '/api/assistant/call', '/api/assistant/call/line');
  const isWaiting = call.status === 'waiting';
  const isOpen = isWaiting || call.status === 'connecting' || call.status === 'live';
  const lines = call.lines.filter((line) => line.text.trim());
  const isEmergency = lines.some(
    (line) => line.who === 'user' && evaluateUserMessageGuardrails(line.text, language).emergency
  );

  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  // In braces: newer browsers return a promise here, which React would take for a clean-up function
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [call.lines]);

  const start = () =>
    call.start({
      locale: language,
      pet: pet?.species ? { species: pet.species, ageMonths: pet.age_months ?? null } : null,
    });
  const close = () => {
    call.end();
    onClose(lines);
  };

  return (
    <section aria-labelledby="ai-call-title" className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2
            id="ai-call-title"
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-bold text-content-primary focus:outline-none"
          >
            {t('ai:call.title')}
          </h2>
          <p className="text-base tabular-nums text-content-secondary">
            {callClock(call.seconds, locale)} / {callClock(CALL_LIMIT_SECONDS, locale)}
          </p>
        </div>
        <p role="status" className="text-base font-semibold text-content-primary">
          {isWaiting && call.place > 0
            ? t('ai:call.line.place', { place: formatNumber(call.place, locale) })
            : t(`ai:call.status.${call.status}`)}
        </p>
        {isWaiting && <p className="text-base text-content-secondary">{t('ai:call.line.stay')}</p>}

        {isEmergency && (
          <div role="alert" className="space-y-3 rounded-2xl bg-danger-soft p-4">
            <p className="flex items-start gap-2 text-base font-semibold text-danger">
              <Siren className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              {t('ai:emergencyDetected')}
            </p>
            <Link
              href={`/${locale}/emergency`}
              className="inline-flex min-h-[48px] items-center rounded-full bg-emergency-600 px-5 text-base font-semibold text-white hover:bg-emergency-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
            >
              {t('ai:goToMap')}
            </Link>
          </div>
        )}
        {call.problem && (
          <p role="alert" className="flex items-start gap-2 text-base text-danger">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            {t(`ai:call.problem.${call.problem}`)}
          </p>
        )}

        {call.status === 'idle' ? (
          <ul className="list-disc space-y-2 pl-5 text-base text-content-secondary">
            {(['notVet', 'google', 'limits', 'line'] as const).map((key) => (
              <li key={key}>{t(`ai:call.before.${key}`)}</li>
            ))}
          </ul>
        ) : (
          lines.map((line) => (
            <div key={line.id} className="space-y-1">
              <p className="text-sm font-semibold text-accent">{t(`ai:call.who.${line.who}`)}</p>
              <p className="break-words text-base text-content-primary">
                {line.who === 'model' ? removeUnsafeAdvice(line.text) : line.text}
              </p>
              {isUnsafe(line) && (
                <p role="alert" className="flex items-start gap-2 text-base font-semibold text-danger">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  {t('ai:call.unsafe')}
                </p>
              )}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <div className="flex flex-wrap gap-3 border-t border-stroke-subtle p-3 sm:px-6 sm:py-4">
        {isOpen ? (
          <>
            <Button
              key="end"
              variant="danger"
              leftIcon={<PhoneOff className="h-5 w-5" aria-hidden="true" />}
              onClick={() => call.end()}
            >
              {t(isWaiting ? 'ai:call.line.leave' : 'ai:call.end')}
            </Button>
            <Button
              key="mute"
              variant="secondary"
              disabled={call.status !== 'live'}
              leftIcon={call.isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              onClick={call.toggleMute}
            >
              {t(call.isMuted ? 'ai:call.unmute' : 'ai:call.mute')}
            </Button>
          </>
        ) : (
          <>
            {/* First, where the end button was, so that a double tap does not start a new call */}
            <Button key="back" variant="secondary" onClick={close}>
              {t('ai:call.back')}
            </Button>
            <Button key="start" leftIcon={<Phone className="h-5 w-5" aria-hidden="true" />} onClick={start}>
              {t(call.status === 'ended' ? 'ai:call.again' : 'ai:call.start')}
            </Button>
          </>
        )}
      </div>
      <audio ref={audioRef} autoPlay className="hidden" />
    </section>
  );
}
