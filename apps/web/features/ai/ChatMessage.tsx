'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { ArrowRight, MapPin, Mic, PawPrint, Siren, Square, Volume2 } from '@pranora/ui';
import type { AIMessageRow } from '@pranora/api';
import { AssessmentCard } from './AssessmentCard';
import { BookingCard, EmergencyClinics, HandoffCard } from './ChatCards';
import { RevealText, revealTime } from './RevealText';

/** Replies are shared with the mobile app and carry emoji. The web shows icons instead. */
export function stripEmoji(text: string): string {
  return text.replace(/\p{Extended_Pictographic}[\u{FE0F}\u{200D}]*[ \t]?/gu, '');
}

/**
 * Splits a care answer into its parts: the "[whose details were used]:" line in front,
 * the answer, and the closing note that starts with a light bulb.
 */
export function splitReply(content: string): { context: string | null; body: string; note: string | null } {
  const [main = '', note] = content.split(/\n\n💡\s*/u);
  const context = main.match(/^\[([^\]]+)\]:\n/);
  return {
    context: context ? stripEmoji(context[1] ?? '').trim() : null,
    body: stripEmoji(context ? main.slice(context[0].length) : main).trim(),
    note: note?.trim() ?? null,
  };
}

const LINK_BUTTON =
  'inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-stroke-medium bg-app-card px-4 text-sm font-semibold text-content-primary transition-colors hover:border-stroke-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus';

export function AssistantAvatar() {
  return (
    <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-600 sm:flex">
      <PawPrint className="h-[18px] w-[18px] text-white" aria-hidden="true" />
    </span>
  );
}

export interface ChatMessageProps {
  message: AIMessageRow;
  isLive: boolean;
  isPlaying: boolean;
  onSpeak: (text: string, id: string) => void;
  onAnswer: (text: string) => void;
}

export function ChatMessage({ message, isLive, isPlaying, onSpeak, onAnswer }: ChatMessageProps) {
  const { t, locale } = useLocale();

  if (message.role === 'user') {
    return (
      <div className="chat-in flex justify-end">
        <div className="max-w-[85%] rounded-3xl rounded-br-md bg-green-600 px-4 py-3 text-base text-white sm:max-w-[70%]">
          {message.is_voice && (
            <span className="mb-1 flex items-center gap-1.5 text-sm">
              <Mic className="h-4 w-4" aria-hidden="true" />
              {t('ai:voiceBadge')}
            </span>
          )}
          {message.photo && (
            <img src={message.photo} alt={t('ai:photoSent')} className="mb-2 max-h-64 w-full rounded-2xl object-cover" />
          )}
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  const { context, body, note } = splitReply(message.content);
  const booking = message.proposed_booking;
  // The booking card already shows the details, so the text only asks the question
  const text = !booking ? body : booking.status === 'pending_confirmation' ? t('ai:bookingConfirm') : null;
  const urgent = message.emergency_flag;
  // What belongs to the answer follows its words. In an emergency everything is there at once.
  const after = urgent
    ? {}
    : { className: 'chat-in', style: { animationDelay: `${text ? revealTime(text) : 0}ms` } };

  return (
    <div className="chat-in flex items-start gap-3">
      <AssistantAvatar />
      <div
        className={`min-w-0 flex-1 rounded-3xl rounded-tl-md px-4 py-3 sm:max-w-[85%] sm:px-5 sm:py-4 ${
          urgent ? 'border border-danger-line bg-danger-soft' : 'bg-app-elevated'
        }`}
      >
        {urgent ? (
          <p className="mb-2 flex items-center gap-2 text-base font-semibold text-danger">
            <Siren className="h-5 w-5 shrink-0" aria-hidden="true" />
            {stripEmoji(t('ai:emergencyBannerTitle'))}
          </p>
        ) : (
          <p className="mb-1 text-sm font-medium text-content-secondary">
            {t('ai:aiLabel')}
            {context && ` · ${context}`}
          </p>
        )}

        {text && (
          <p className="whitespace-pre-wrap break-words text-base text-content-primary">
            {urgent ? text : <RevealText text={text} />}
          </p>
        )}

        <div {...after}>
          {message.assessment && <AssessmentCard assessment={message.assessment} />}

          {urgent && (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/${locale}/emergency`}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emergency-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emergency-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
                >
                  <Siren className="h-4 w-4" aria-hidden="true" />
                  {t('ai:emergencyHelp')}
                </Link>
                <Link href={`/${locale}/map?emergency=true`} className={LINK_BUTTON}>
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {t('ai:viewEmergencyMap')}
                </Link>
              </div>
              <div className="mt-4">
                <h2 className="text-sm font-semibold text-content-primary">{t('ai:emergencyFirstAidTitle')}</h2>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-content-primary">
                  <li>{t('ai:emergencyFirstAid1')}</li>
                  <li>{t('ai:emergencyFirstAid2')}</li>
                </ul>
              </div>
              {message.emergency_clinics && message.emergency_clinics.length > 0 && (
                <EmergencyClinics clinics={message.emergency_clinics} />
              )}
            </>
          )}

          {message.links && message.links.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {message.links.map((link) => (
                <Link key={link.path} href={`/${locale}${link.path}`} className={LINK_BUTTON}>
                  {link.label}
                  <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}

          {booking && <BookingCard booking={booking} onAnswer={onAnswer} />}

          {message.handoff_flag && !urgent && (
            <HandoffCard
              handoff={message.handoff_data ?? { reason: 'user_requested', clinics: [] }}
              isLive={isLive}
            />
          )}

          {note && <p className="mt-3 text-sm text-content-secondary">{note}</p>}

          <button
            type="button"
            onClick={() => onSpeak(body, message.id)}
            className="-mb-2 -ml-2 mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
          >
            {isPlaying ? (
              <Square className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
            {t(isPlaying ? 'ai:voiceStopAudio' : 'ai:voicePlayAudio')}
          </button>
        </div>
      </div>
    </div>
  );
}
