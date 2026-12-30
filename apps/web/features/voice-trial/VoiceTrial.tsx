'use client';

import React, { useRef } from 'react';
import { removeUnsafeAdvice } from '@pranora/api';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { AlertCircle, Button, Card, Mic, MicOff, Phone, PhoneOff } from '@pranora/ui';
import { DashboardSection, PageHeading } from '@/components/dashboard';
import { useSession } from '@/hooks/useSession';
import { TAKA_PER_DOLLAR } from './callCost';
import { CALL_LIMIT_SECONDS, useVoiceCall, type CallLine } from './useVoiceCall';

const TO_TRY = ['care', 'emergency', 'medicine', 'unclear', 'interrupt'] as const;

const squeeze = (text: string) => text.replace(/\s+/g, '');
/** True when the written chat would have cut something out. Spoken words cannot be taken back. */
const isUnsafe = ({ who, text }: CallLine) => who === 'model' && squeeze(removeUnsafeAdvice(text)) !== squeeze(text);

/** For admins only: talk to the AI to judge its Bangla, speed and cost before pet owners get it. */
export function VoiceTrial() {
  const { t, locale } = useLocale();
  const { isDemo } = useSession();
  const audioRef = useRef<HTMLAudioElement>(null);
  const call = useVoiceCall(audioRef);
  const isOpen = call.status === 'connecting' || call.status === 'live';

  const clock = (seconds: number) => {
    const two = (n: number) => formatNumber(n, locale, { minimumIntegerDigits: 2 });
    return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
  };
  const cost =
    call.dollars === null
      ? t('dash-admin:voiceTrial.noCost')
      : `৳${formatNumber(call.dollars * TAKA_PER_DOLLAR, locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <>
      <PageHeading title={t('dash-admin:nav.voice-trial')} text={t('dash-admin:voiceTrial.text')} />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p role="status" className="text-lg font-semibold text-content-primary">
            {t(`dash-admin:voiceTrial.status.${call.status}`)}
          </p>
          <p className="text-base tabular-nums text-content-secondary">
            {clock(call.seconds)} / {clock(CALL_LIMIT_SECONDS)}
          </p>
        </div>

        {call.problem && (
          <div role="alert" className="flex items-start gap-2 text-base text-danger">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <div className="min-w-0">
              <p>{t(`dash-admin:voiceTrial.problem.${call.problem}`)}</p>
              {call.detail && <p className="break-words text-sm text-content-secondary">{call.detail}</p>}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {isOpen ? (
            <>
              <Button variant="danger" leftIcon={<PhoneOff className="h-5 w-5" />} onClick={() => call.end()}>
                {t('dash-admin:voiceTrial.end')}
              </Button>
              <Button
                variant="secondary"
                aria-pressed={call.isMuted}
                disabled={call.status !== 'live'}
                leftIcon={call.isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                onClick={call.toggleMute}
              >
                {t(`dash-admin:voiceTrial.${call.isMuted ? 'unmute' : 'mute'}`)}
              </Button>
            </>
          ) : (
            // The key keeps it from fading out of the red of the button it replaces
            <Button key="start" leftIcon={<Phone className="h-5 w-5" />} disabled={isDemo} onClick={call.start}>
              {t(`dash-admin:voiceTrial.${call.status === 'ended' ? 'again' : 'start'}`)}
            </Button>
          )}
        </div>
        <p className="text-base text-content-secondary">
          {t(isDemo ? 'dash-admin:voiceTrial.demo' : 'dash-admin:voiceTrial.privacy')}
        </p>
        <audio ref={audioRef} autoPlay className="hidden" />
      </Card>

      {call.status !== 'idle' && (
        <DashboardSection title={t('dash-admin:voiceTrial.transcript')}>
          <Card className="space-y-4">
            {call.lines.every((line) => !line.text) && (
              <p className="text-base text-content-secondary">{t('dash-admin:voiceTrial.noWords')}</p>
            )}
            {call.lines
              .filter((line) => line.text)
              .map((line) => (
                <div key={line.id} className="space-y-1">
                  <p className="text-sm font-semibold text-accent">{t(`dash-admin:voiceTrial.who.${line.who}`)}</p>
                  <p className="break-words text-base text-content-primary">{line.text}</p>
                  {isUnsafe(line) && (
                    <p className="flex items-start gap-2 text-base text-danger">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                      {t('dash-admin:voiceTrial.unsafe')}
                    </p>
                  )}
                </div>
              ))}
            <p className="border-t border-stroke-subtle pt-3 text-base text-content-primary">
              {t('dash-admin:voiceTrial.cost')}: <strong>{cost}</strong>
            </p>
            <p className="text-sm text-content-secondary">
              {t('dash-admin:voiceTrial.costNote', { rate: formatCurrency(TAKA_PER_DOLLAR, locale) })}
            </p>
          </Card>
        </DashboardSection>
      )}

      <DashboardSection title={t('dash-admin:voiceTrial.tryTitle')}>
        <Card>
          <ul className="list-disc space-y-2 pl-5 text-base text-content-primary">
            {TO_TRY.map((key) => (
              <li key={key}>{t(`dash-admin:voiceTrial.try.${key}`)}</li>
            ))}
          </ul>
        </Card>
      </DashboardSection>
    </>
  );
}
