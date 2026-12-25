'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useLocale } from '@pranora/i18n';
import {
  CalendarCheck,
  Check,
  LayoutGrid,
  Mic,
  Plus,
  Scissors,
  Send,
  ShoppingBag,
  Siren,
  Square,
  Stethoscope,
  Switch,
  Syringe,
  type LucideIcon,
} from '@pranora/ui';
import type { PetRow, AIMessageRow, AIConversationRow } from '@pranora/api';
import { generateAssistantReply, getNearbyClinics, buildPetContextInfo, formatVoiceDuration } from '@pranora/api';
import { AssistantAvatar, ChatMessage, splitReply } from './ChatMessage';
import { useSession } from '../../hooks/useSession';
import { useToast } from '../../components/ToastProvider';
import { getCurrentCoords, DHAKA_CENTER } from '../../lib/geolocation';

const HEADER_BUTTON =
  'inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-2 rounded-full border border-stroke-medium px-3 text-sm font-semibold text-content-primary transition-colors hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus disabled:opacity-50 sm:px-4';
const ROUND_BUTTON =
  'inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg disabled:opacity-50';

export interface AIChatProps {
  pets?: PetRow[];
  selectedPet?: PetRow | null;
  onSelectPet?: (pet: PetRow) => void;
  conversation?: AIConversationRow | null;
  initialMessages?: AIMessageRow[];
}

export function AIChat({
  pets = [],
  selectedPet: initialSelectedPet = null,
  onSelectPet: propOnSelectPet,
  initialMessages = [],
}: AIChatProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();

  const [selectedPet, setSelectedPet] = useState<PetRow | null>(initialSelectedPet ?? pets[0] ?? null);
  const [sharePetContext, setSharePetContext] = useState<boolean>(false);
  const [messages, setMessages] = useState<AIMessageRow[]>(() => {
    if (initialMessages.length > 0) return initialMessages;
    return [
      {
        id: 'msg-welcome',
        conversation_id: 'default-conv',
        role: 'assistant',
        content: t('ai:greeting'),
        is_voice: false,
        emergency_flag: false,
        handoff_flag: false,
        emergency_clinics: null,
        proposed_booking: null,
        handoff_data: null,
        created_at: new Date().toISOString(),
      },
    ];
  });

  const [inputContent, setInputContent] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const receivedTranscriptRef = useRef<boolean>(false);
  const messagesRef = useRef<AIMessageRow[]>(messages);
  const feedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Scrolls only the message list, never the page. A new answer starts with the question above it.
  useEffect(() => {
    const feed = feedRef.current;
    const items = feed?.querySelectorAll<HTMLElement>('[data-message]');
    const last = items?.[Math.max(0, items.length - 2)];
    if (!feed || !last) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    feed.scrollTo({ top: isTyping ? feed.scrollHeight : last.offsetTop - 16, behavior: calm ? 'auto' : 'smooth' });
  }, [messages.length, isTyping]);

  // The question box grows with the text, up to its max height
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight + 2}px`;
  }, [inputContent, isRecording]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const handleSelectPet = (pet: PetRow) => {
    setSelectedPet(pet);
    if (propOnSelectPet) propOnSelectPet(pet);
  };

  // AI-6: Web Speech Synthesis (TTS)
  const speakText = (text: string, msgId: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    window.speechSynthesis.cancel();
    if (playingMessageId === msgId) {
      setPlayingMessageId(null);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isBangla ? 'bn-BD' : 'en-US';
    utterance.rate = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const matchVoice = voices.find((v) => v.lang.startsWith(isBangla ? 'bn' : 'en'));
    if (matchVoice) {
      utterance.voice = matchVoice;
    }

    utterance.onstart = () => setPlayingMessageId(msgId);
    utterance.onend = () => setPlayingMessageId(null);
    utterance.onerror = () => setPlayingMessageId(null);

    window.speechSynthesis.speak(utterance);
  };

  // AI-6: Voice Recognition (STT) with reliable click/tap toggle & fallback
  const clearVoiceTimer = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
  };

  const reportVoiceNotHeard = () => showToast({ type: 'emergency', message: t('ai:voiceNotHeard') });

  const startVoiceRecording = () => {
    if (isRecording || isTyping) return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast({ type: 'emergency', message: t('ai:voiceNotSupported') });
      return;
    }
    setIsRecording(true);
    setRecordingSeconds(0);
    receivedTranscriptRef.current = false;

    clearVoiceTimer();
    voiceTimerRef.current = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = isBangla ? 'bn-BD' : 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          receivedTranscriptRef.current = true;
          setIsRecording(false);
          clearVoiceTimer();
          handleSendMessage(transcript, true);
        }
      };

      recognition.onerror = () => {
        setIsRecording(false);
        clearVoiceTimer();
        recognitionRef.current = null;
        if (!receivedTranscriptRef.current) {
          receivedTranscriptRef.current = true;
          reportVoiceNotHeard();
        }
      };

      recognition.onend = () => {
        setIsRecording(false);
        clearVoiceTimer();
        recognitionRef.current = null;
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      recognitionRef.current = null;
      setIsRecording(false);
      clearVoiceTimer();
      reportVoiceNotHeard();
    }
  };

  const stopVoiceRecording = () => {
    if (!isRecording) return;
    setIsRecording(false);
    clearVoiceTimer();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
      // If browser STT didn't yield a transcript shortly after stop, say so
      setTimeout(() => {
        if (!receivedTranscriptRef.current) {
          receivedTranscriptRef.current = true;
          reportVoiceNotHeard();
        }
      }, 350);
    } else if (!receivedTranscriptRef.current) {
      receivedTranscriptRef.current = true;
      reportVoiceNotHeard();
    }
  };

  /** Real clinics near the user. Distance is only shown when we know where they are. */
  const findClinics = async (emergency: boolean) => {
    const coords = await getCurrentCoords();
    const rows = await getNearbyClinics(supabase, {
      ...(coords ?? DHAKA_CENTER),
      radiusM: 30000,
      emergency,
      limit: 3,
    });
    return rows.map((c) => ({
      locationId: c.locationId,
      nameBn: c.nameBn ?? c.nameEn ?? '',
      nameEn: c.nameEn ?? c.nameBn ?? '',
      addressBn: c.addressBn ?? '',
      addressEn: c.addressEn ?? '',
      phone: c.phone ?? '',
      distanceKm: coords ? `${(c.distanceM / 1000).toFixed(1)} km` : '',
      isOpen: c.isOpenNow,
      is24h: c.is24h,
      lat: c.lat,
      lng: c.lng,
    }));
  };

  /** Shows the advice at once, then adds the clinics when they arrive. */
  const addClinics = async (message: AIMessageRow) => {
    if (!message.emergency_flag && !message.handoff_data) return;
    try {
      const clinics = await findClinics(message.emergency_flag);
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== message.id) return m;
          return m.emergency_flag
            ? { ...m, emergency_clinics: clinics }
            : { ...m, handoff_data: m.handoff_data && { ...m.handoff_data, clinics } };
        })
      );
    } catch {
      showToast({ type: 'emergency', message: t('ai:noClinicsFound') });
    }
  };

  const handleSendMessage = (textToSend?: string, isVoice: boolean = false) => {
    const rawText = (textToSend ?? inputContent).trim();
    if (!rawText || isTyping) return;
    const text = rawText.slice(0, 1500);

    const userMessage: AIMessageRow = {
      id: `user-${Date.now()}`,
      conversation_id: 'conv-active',
      role: 'user',
      content: text,
      is_voice: isVoice,
      emergency_flag: false,
      handoff_flag: false,
      emergency_clinics: null,
      proposed_booking: null,
      handoff_data: null,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) {
      setInputContent('');
    }
    setIsTyping(true);

    // Generate AI response with guardrail checks, consent-based pet context & booking logic
    setTimeout(() => {
      try {
        const petContext =
          sharePetContext && selectedPet ? buildPetContextInfo(selectedPet) : null;

        const lastPendingBooking =
          messagesRef.current
            .slice()
            .reverse()
            .find(
              (m) =>
                m.proposed_booking &&
                m.proposed_booking.status === 'pending_confirmation'
            )?.proposed_booking ?? null;

        const reply = generateAssistantReply(
          text,
          locale === 'en' ? 'en' : 'bn',
          petContext,
          lastPendingBooking,
          isLive
        );

        const assistantMessage: AIMessageRow = {
          id: `ai-${Date.now()}`,
          conversation_id: 'conv-active',
          role: 'assistant',
          content: reply.content,
          is_voice: isVoice,
          emergency_flag: reply.emergency_flag,
          handoff_flag: reply.handoff_flag,
          emergency_clinics: reply.emergency_clinics ?? null,
          proposed_booking: reply.proposed_booking ?? null,
          handoff_data: reply.handoff_data ?? null,
          links: reply.links ?? null,
          created_at: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, assistantMessage]);
        if (isLive) void addClinics(assistantMessage);

        if (isVoice) {
          speakText(splitReply(reply.content).body, assistantMessage.id);
        }
      } catch {
        const fallbackMsg: AIMessageRow = {
          id: `ai-err-${Date.now()}`,
          conversation_id: 'conv-active',
          role: 'assistant',
          content: t('ai:errorReply'),
          is_voice: false,
          emergency_flag: false,
          handoff_flag: true,
          emergency_clinics: null,
          proposed_booking: null,
          handoff_data: null,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, fallbackMsg]);
      } finally {
        setIsTyping(false);
      }
    }, 450);
  };

  const startNewChat = () => {
    window.speechSynthesis?.cancel();
    setPlayingMessageId(null);
    setMessages((prev) => [
      {
        ...prev[0]!,
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        content: t('ai:greeting'),
        is_voice: false,
        emergency_flag: false,
        handoff_flag: false,
        emergency_clinics: null,
        proposed_booking: null,
        handoff_data: null,
        links: null,
      },
    ]);
    inputRef.current?.focus();
  };

  const suggestions: Array<{ icon: LucideIcon; text: string }> = [
    { icon: LayoutGrid, text: t('ai:promptServices') },
    { icon: CalendarCheck, text: t('ai:promptBookingHelp') },
    { icon: ShoppingBag, text: t('ai:promptFood') },
    { icon: Syringe, text: t('ai:promptVaccine') },
    { icon: Scissors, text: t('ai:promptGrooming') },
    { icon: Siren, text: t('ai:promptEmergencyTest') },
  ];

  const isNewChat = messages.length === 1 && /^(msg-)?welcome/.test(messages[0]?.id ?? '');
  const hasText = inputContent.trim().length > 0;

  return (
    <div className="mx-auto flex h-[calc(100dvh-11.5rem)] min-h-[440px] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-stroke-subtle bg-app-card md:h-[calc(100dvh-9.5rem)]">
      {/* Header, with the disclaimer always in view */}
      <header className="flex items-center gap-3 border-b border-stroke-subtle px-4 py-3 sm:px-6">
        <AssistantAvatar />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight text-content-primary">{t('ai:pageTitle')}</h1>
          <p className="text-sm text-content-secondary">{t('ai:disclaimer')}</p>
        </div>
        <button
          type="button"
          onClick={() => handleSendMessage(t('ai:promptHandoff'))}
          disabled={isTyping}
          aria-label={t('ai:quickHandoffBtn')}
          title={t('ai:quickHandoffBtn')}
          className={HEADER_BUTTON}
        >
          <Stethoscope className="h-5 w-5 text-accent" aria-hidden="true" />
          <span className="hidden sm:inline">{t('ai:quickHandoffBtn')}</span>
        </button>
        {!isNewChat && (
          <button
            type="button"
            onClick={startNewChat}
            disabled={isTyping}
            aria-label={t('ai:newChat')}
            title={t('ai:newChat')}
            className={HEADER_BUTTON}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span className="hidden sm:inline">{t('ai:newChat')}</span>
          </button>
        )}
      </header>

      {/* AI-3: the pet's details are used only while this is on */}
      {pets.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 border-b border-stroke-subtle px-4 sm:px-6">
          <Switch
            size="sm"
            checked={sharePetContext}
            onChange={setSharePetContext}
            label={t('ai:petShare')}
          />
          {sharePetContext && (
            <div role="group" aria-label={t('ai:selectPetPrompt')} className="flex flex-wrap gap-2 pb-2 sm:py-1">
              {pets.map((pet) => {
                const selected = pet.id === selectedPet?.id;
                return (
                  <button
                    key={pet.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectPet(pet)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus ${
                      selected
                        ? 'border-stroke-active bg-app-tinted text-content-primary'
                        : 'border-stroke-subtle text-content-secondary hover:text-content-primary'
                    }`}
                  >
                    {selected && <Check className="h-4 w-4 text-accent" aria-hidden="true" />}
                    {pet.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div
        ref={feedRef}
        tabIndex={0}
        role="log"
        aria-live="polite"
        aria-label={t('ai:sessionLabel')}
        className="relative flex-1 overflow-y-auto overscroll-contain p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stroke-focus sm:p-6"
      >
        {isNewChat ? (
          <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center">
            <h2 className="text-2xl font-bold text-content-primary">{t('ai:startTitle')}</h2>
            <p className="mt-1 text-base text-content-secondary">{t('ai:startHint')}</p>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {suggestions.map(({ icon: Icon, text }) => (
                <li key={text}>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(text)}
                    className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-stroke-subtle bg-app-elevated px-4 py-3 text-left text-base font-medium text-content-primary transition-colors hover:border-stroke-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus sm:h-full"
                  >
                    <Icon
                      className={`h-5 w-5 shrink-0 ${Icon === Siren ? 'text-danger' : 'text-accent'}`}
                      aria-hidden="true"
                    />
                    {text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-5">
            {messages
              .filter((m) => !/^(msg-)?welcome/.test(m.id))
              .map((m) => (
                <div key={m.id} data-message>
                  <ChatMessage
                    message={m}
                    isLive={isLive}
                    isPlaying={playingMessageId === m.id}
                    onSpeak={speakText}
                    onAnswer={(text) => handleSendMessage(text)}
                  />
                </div>
              ))}
            {isTyping && (
              <div className="flex items-center gap-3">
                <AssistantAvatar />
                <div className="flex items-center gap-1.5 rounded-3xl rounded-tl-md bg-app-elevated px-5 py-4">
                  <span className="sr-only">{t('ai:thinking')}</span>
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      style={{ animationDelay: `${delay}ms` }}
                      className="h-2 w-2 rounded-full bg-accent motion-safe:animate-bounce"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input. The round button sends when there is text, and listens when there is none. */}
      <div className="border-t border-stroke-subtle p-3 sm:px-6 sm:py-4">
        {isRecording ? (
          <div className="flex items-center gap-3 rounded-[28px] bg-danger-soft pl-5">
            <span className="h-3 w-3 shrink-0 rounded-full bg-emergency-600 motion-safe:animate-pulse" />
            <p className="min-w-0 flex-1 text-sm font-medium text-danger" role="status">
              {t('ai:voiceRecording')}
            </p>
            <span className="text-sm tabular-nums text-danger">{formatVoiceDuration(recordingSeconds)}</span>
            <button
              type="button"
              onClick={stopVoiceRecording}
              aria-label={t('ai:voiceReleaseToSend')}
              title={t('ai:voiceReleaseToSend')}
              className={`${ROUND_BUTTON} bg-emergency-600 text-white hover:bg-emergency-700`}
            >
              <Square className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <label htmlFor="ai-question" className="sr-only">
              {t('ai:placeholder')}
            </label>
            <textarea
              id="ai-question"
              ref={inputRef}
              rows={1}
              maxLength={1500}
              value={inputContent}
              onChange={(e) => setInputContent(e.target.value)}
              onKeyDown={(e) => {
                // Shift+Enter adds a line. Enter that picks a word in a Bangla keyboard does not send.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={t('ai:placeholder')}
              className="max-h-36 min-h-[56px] min-w-0 flex-1 resize-none rounded-[28px] border border-stroke-medium bg-app-bg px-5 py-3.5 text-base text-content-primary placeholder:text-content-secondary focus:border-stroke-active focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            />
            {hasText ? (
              <button
                type="submit"
                disabled={isTyping}
                aria-label={t('ai:send')}
                title={t('ai:send')}
                className={`${ROUND_BUTTON} bg-green-600 text-white hover:bg-green-700`}
              >
                <Send className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={startVoiceRecording}
                disabled={isTyping}
                aria-label={t('ai:voiceTapToSpeak')}
                title={t('ai:voiceTapToSpeak')}
                className={`${ROUND_BUTTON} border border-stroke-medium bg-app-elevated text-accent hover:border-stroke-active`}
              >
                <Mic className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
