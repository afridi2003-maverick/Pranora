'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useLocale } from '@pranora/i18n';
import {
  CalendarCheck,
  Camera,
  Check,
  History,
  LayoutGrid,
  Mic,
  Phone,
  Plus,
  Scissors,
  Send,
  ShoppingBag,
  Siren,
  Square,
  Stethoscope,
  Switch,
  Syringe,
  X,
  type LucideIcon,
} from '@pranora/ui';
import type { PetRow, AIMessageRow, AIConversationRow, AssistantAnswer } from '@pranora/api';
import {
  buildPetContextInfo,
  evaluateUserMessageGuardrails,
  formatVoiceDuration,
  generateAssistantReply,
  getNearbyClinics,
  removeUnsafeAdvice,
} from '@pranora/api';
import { AssistantAvatar, ChatMessage, splitReply } from './ChatMessage';
import { ThinkingBubble } from './ThinkingBubble';
import { useSpeaker } from './useSpeaker';
import { readPhoto } from '../provider/readPhoto';
import { PastChats } from './PastChats';
import { useSavedChat } from './useSavedChat';
import { VoiceCallPanel, type CallLine } from '../voice-call';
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

/** The part of the browser's speech recognition used here. TypeScript does not describe it. */
interface SpeechRecognizer {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognizer;
  webkitSpeechRecognition?: new () => SpeechRecognizer;
};

export function AIChat({
  pets = [],
  selectedPet: initialSelectedPet = null,
  onSelectPet: propOnSelectPet,
  initialMessages = [],
}: AIChatProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive, authFetch } = useSession();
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
  // Photos and AI answers need a signed-in person and an API key on the server
  const [aiReady, setAiReady] = useState(false);
  const [canCall, setCanCall] = useState(false);
  const [isCalling, setIsCalling] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [canSave, setCanSave] = useState(false);
  const saver = useSavedChat(messages, canSave);
  const [photo, setPhoto] = useState<string | null>(null);
  const lastPhotoRef = useRef<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  // Goes up with every new chat, so that a late answer does not land in the wrong one
  const chatNumberRef = useRef(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recognitionRef = useRef<SpeechRecognizer | null>(null);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const receivedTranscriptRef = useRef<boolean>(false);
  const messagesRef = useRef<AIMessageRow[]>(messages);
  const feedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (!isLive) return;
    let current = true;
    fetch('/api/assistant')
      .then((res) => res.json())
      .then((body) => {
        if (!current) return;
        setAiReady(body.ready === true);
        setCanCall(body.canCall === true);
        setCanSave(body.canSave === true);
      })
      .catch(() => {}); // the built-in answers still work
    return () => {
      current = false;
    };
  }, [isLive]);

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

  // AI-6: reads an answer aloud
  const speaker = useSpeaker((lang) =>
    showToast({ type: 'emergency', message: t(lang === 'bn' ? 'ai:voiceNoBangla' : 'ai:voiceNoSound') })
  );
  const speakText = (text: string, msgId: string) => {
    if (speaker.playingId === msgId) speaker.stop();
    else void speaker.speak(text, msgId);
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
      (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast({ type: 'emergency', message: t('ai:voiceNotSupported') });
      return;
    }
    speaker.stop(); // or the microphone hears the answer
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

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          receivedTranscriptRef.current = true;
          setIsRecording(false);
          clearVoiceTimer();
          void sendRef.current(transcript, true);
        }
      };

      recognition.onerror = (event) => {
        if (receivedTranscriptRef.current) return;
        receivedTranscriptRef.current = true; // onend follows, and must not report again
        const reason = event?.error;
        if (reason === 'not-allowed') {
          showToast({ type: 'emergency', message: t('ai:voiceMicBlocked') });
        } else if (reason === 'network' || reason === 'service-not-allowed' || reason === 'language-not-supported') {
          showToast({ type: 'emergency', message: t('ai:voiceNotSupported') });
        } else {
          reportVoiceNotHeard();
        }
      };

      // Runs last, after the words have arrived or failed to
      recognition.onend = () => {
        setIsRecording(false);
        clearVoiceTimer();
        recognitionRef.current = null;
        if (!receivedTranscriptRef.current) reportVoiceNotHeard();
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

  /** Stops listening. The words can still take a moment to arrive, so onresult or onend finishes. */
  const stopVoiceRecording = () => {
    setIsRecording(false);
    clearVoiceTimer();
    try {
      recognitionRef.current?.stop();
    } catch {}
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

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPhoto(await readPhoto(file));
      inputRef.current?.focus();
    } catch {
      showToast({ type: 'emergency', message: t('ai:photoUnreadable') });
    }
  };

  const newMessage = (message: Pick<AIMessageRow, 'role' | 'content'> & Partial<AIMessageRow>): AIMessageRow => ({
    id: `${message.role}-${crypto.randomUUID()}`,
    conversation_id: 'conv-active',
    is_voice: false,
    emergency_flag: false,
    handoff_flag: false,
    proposed_booking: null,
    created_at: new Date().toISOString(),
    ...message,
  });

  const addAnswer = (message: AIMessageRow) => {
    setMessages((prev) => [...prev, message]);
    if (isLive) void addClinics(message);
    if (message.is_voice) speakText(splitReply(message.content).body, message.id);
  };

  const openCall = () => {
    speaker.stop(); // or the microphone hears the answer
    setIsCalling(true);
  };

  /** Adds what was said to the chat, so that the written answers know it too. */
  const closeCall = (lines: CallLine[]) => {
    setIsCalling(false);
    const said = lines
      .map(({ who, text }) =>
        who === 'user'
          ? newMessage({ role: 'user', content: text.trim().slice(0, 1500), is_voice: true })
          : newMessage({ role: 'assistant', content: removeUnsafeAdvice(text) })
      )
      .filter((message) => message.content);
    setMessages((prev) => [...prev, ...said]);
    // An emergency also gets the written steps and the nearest clinics
    const language = locale === 'en' ? 'en' : 'bn';
    const urgent = lines.find((l) => l.who === 'user' && evaluateUserMessageGuardrails(l.text, language).emergency);
    if (urgent) {
      addAnswer(newMessage({ role: 'assistant', ...generateAssistantReply(urgent.text, language, null, null, isLive) }));
    }
  };

  /** Asks the AI on our server. Null means it could not answer. */
  const askServer = async (text: string, newPhoto: string | null): Promise<AssistantAnswer | null> => {
    if (newPhoto) lastPhotoRef.current = newPhoto;
    const pet = sharePetContext && selectedPet ? buildPetContextInfo(selectedPet) : null;
    const history = messagesRef.current
      .filter((m) => !/^(msg-)?welcome/.test(m.id))
      .slice(-8)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        text: [m.content, ...(m.assessment?.observations ?? []), ...(m.assessment?.causes.map((c) => c.name) ?? [])]
          .join('\n')
          .slice(0, 1500),
      }));
    while (history[0]?.role === 'assistant') history.shift();
    try {
      const res = await authFetch('/api/assistant', {
        method: 'POST',
        body: JSON.stringify({
          text,
          locale: locale === 'en' ? 'en' : 'bn',
          photo: lastPhotoRef.current?.split(',')[1] ?? null,
          photoIsNew: newPhoto !== null,
          pet: pet?.species ? { species: pet.species, ageMonths: pet.age_months ?? null } : null,
          history,
        }),
      });
      return res.ok ? ((await res.json()) as AssistantAnswer) : null;
    } catch {
      return null;
    }
  };

  const handleSendMessage = async (textToSend?: string, isVoice: boolean = false) => {
    const sentPhoto = photo;
    const rawText = (textToSend ?? inputContent).trim() || (sentPhoto ? t('ai:photoQuestion') : '');
    if (!rawText || isTyping) return;
    const text = rawText.slice(0, 1500);

    const chatNumber = chatNumberRef.current;
    const isCurrentChat = () => chatNumberRef.current === chatNumber;
    setMessages((prev) => [...prev, newMessage({ role: 'user', content: text, is_voice: isVoice, photo: sentPhoto })]);
    if (!textToSend) setInputContent('');
    setPhoto(null);
    setIsTyping(true);

    try {
      // The built-in answer finds emergencies at once and is the backup when the AI cannot answer
      const pendingBooking =
        [...messagesRef.current].reverse().find((m) => m.proposed_booking?.status === 'pending_confirmation')
          ?.proposed_booking ?? null;
      const builtIn = generateAssistantReply(
        text,
        locale === 'en' ? 'en' : 'bn',
        sharePetContext && selectedPet ? buildPetContextInfo(selectedPet) : null,
        pendingBooking,
        isLive
      );
      const builtInMessage = newMessage({ role: 'assistant', is_voice: isVoice, ...builtIn });

      const wantsVet = text === t('ai:promptHandoff');
      if (!aiReady || wantsVet || (builtIn.emergency_flag && !sentPhoto)) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        if (!isCurrentChat()) return;
        addAnswer(builtInMessage);
        return;
      }

      // With a photo, the emergency steps come first and what the photo shows follows
      if (builtIn.emergency_flag) addAnswer(builtInMessage);

      const answer = await askServer(text, sentPhoto);
      if (!isCurrentChat()) return;
      if (answer) {
        const alreadyWarned = builtIn.emergency_flag;
        addAnswer(
          newMessage({
            role: 'assistant',
            content: answer.reply,
            is_voice: isVoice && !alreadyWarned,
            assessment: answer.assessment,
            links: answer.links,
            emergency_flag: answer.emergency && !alreadyWarned,
            handoff_flag: answer.showClinics && !answer.emergency,
            handoff_data: answer.showClinics && !answer.emergency ? { reason: 'uncertain', clinics: [] } : null,
          })
        );
      } else if (sentPhoto) {
        addAnswer(newMessage({ role: 'assistant', content: t('ai:photoFailed') }));
      } else {
        addAnswer(builtInMessage);
      }
    } catch {
      if (!isCurrentChat()) return;
      addAnswer(newMessage({ role: 'assistant', content: t('ai:errorReply'), handoff_flag: true }));
    } finally {
      if (isCurrentChat()) setIsTyping(false);
    }
  };

  // Speech ends after later renders, so it needs the newest version of the function
  const sendRef = useRef(handleSendMessage);
  useEffect(() => {
    sendRef.current = handleSendMessage;
  });

  /** Leaves the open chat, so that a late answer or an old photo does not reach the next one. */
  const leaveChat = () => {
    speaker.stop();
    chatNumberRef.current += 1;
    setIsTyping(false);
    setPhoto(null);
    lastPhotoRef.current = null;
  };

  const openChat = (id: string, past: AIMessageRow[]) => {
    leaveChat();
    saver?.open(id, past);
    setMessages(past);
    setIsHistoryOpen(false);
  };

  const startNewChat = () => {
    leaveChat();
    saver?.startNew();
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
        {canCall && !isCalling && (
          <button
            type="button"
            onClick={openCall}
            disabled={isTyping || isRecording}
            aria-label={t('ai:call.open')}
            title={t('ai:call.open')}
            className={HEADER_BUTTON}
          >
            <Phone className="h-5 w-5 text-accent" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t('ai:call.open')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleSendMessage(t('ai:promptHandoff'))}
          disabled={isTyping || isCalling}
          aria-label={t('ai:quickHandoffBtn')}
          title={t('ai:quickHandoffBtn')}
          className={HEADER_BUTTON}
        >
          <Stethoscope className="h-5 w-5 text-accent" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t('ai:quickHandoffBtn')}</span>
        </button>
        {saver && !isCalling && (
          <button
            type="button"
            onClick={() => setIsHistoryOpen(true)}
            aria-label={t('ai:history.open')}
            title={t('ai:history.open')}
            className={HEADER_BUTTON}
          >
            <History className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        {!isNewChat && !isCalling && (
          <button
            type="button"
            onClick={startNewChat}
            aria-label={t('ai:newChat')}
            title={t('ai:newChat')}
            className={HEADER_BUTTON}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t('ai:newChat')}</span>
          </button>
        )}
      </header>

      {isHistoryOpen && (
        <PastChats
          canSave={canSave}
          onClose={() => setIsHistoryOpen(false)}
          onOpen={openChat}
          onDeleted={(id) => id === saver?.openChatId && startNewChat()}
        />
      )}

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

      {isCalling && (
        <VoiceCallPanel
          pet={sharePetContext && selectedPet ? buildPetContextInfo(selectedPet) : null}
          onClose={closeCall}
        />
      )}

      {/* Messages */}
      <div
        hidden={isCalling}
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
            {aiReady && <p className="mt-1 text-sm text-content-secondary">{t('ai:aiNotice')}</p>}
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {aiReady && (
                <li className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-stroke-active bg-app-tinted px-4 py-3 text-left text-base font-semibold text-content-primary transition-colors hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
                  >
                    <Camera className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                    {t('ai:photoStart')}
                  </button>
                </li>
              )}
              {suggestions.map(({ icon: Icon, text }) => (
                <li key={text}>
                  <button
                    type="button"
                    onClick={() => void handleSendMessage(text)}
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
                    isPlaying={speaker.playingId === m.id}
                    onSpeak={speakText}
                    onAnswer={(text) => void handleSendMessage(text)}
                  />
                </div>
              ))}
            {isTyping && (
              <ThinkingBubble
                withPhoto={Boolean(messages.filter((m) => m.role === 'user').pop()?.photo)}
              />
            )}
          </div>
        )}
      </div>

      {/* Input. The round button sends when there is text, and listens when there is none. */}
      <div hidden={isCalling} className="border-t border-stroke-subtle p-3 sm:px-6 sm:py-4">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void pickPhoto(e.target.files?.[0]);
            e.target.value = ''; // so the same photo can be picked again
          }}
        />
        {photo && (
          <div className="mb-3 flex items-center gap-3">
            <img src={photo} alt={t('ai:photoChosen')} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
            <p className="min-w-0 flex-1 text-sm text-content-secondary">{t('ai:photoNotice')}</p>
            <button
              type="button"
              onClick={() => setPhoto(null)}
              aria-label={t('ai:photoRemove')}
              title={t('ai:photoRemove')}
              className={HEADER_BUTTON}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
        {isRecording ? (
          <div className="flex items-center gap-3 rounded-[28px] bg-danger-soft pl-5">
            <span className="h-3 w-3 shrink-0 rounded-full bg-emergency-600 motion-safe:animate-pulse" />
            <p className="min-w-0 flex-1 text-sm font-medium text-danger" role="status">
              {t('ai:voiceListening')}
            </p>
            <span className="text-sm tabular-nums text-danger">{formatVoiceDuration(recordingSeconds)}</span>
            <button
              type="button"
              onClick={stopVoiceRecording}
              aria-label={t('ai:voiceStopListening')}
              title={t('ai:voiceStopListening')}
              className={`${ROUND_BUTTON} bg-emergency-600 text-white hover:bg-emergency-700`}
            >
              <Square className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            {aiReady && (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={isTyping}
                aria-label={t('ai:photoAdd')}
                title={t('ai:photoAdd')}
                className={`${ROUND_BUTTON} -mr-1 -ml-1 text-accent hover:bg-app-elevated`}
              >
                <Camera className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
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
                  void handleSendMessage();
                }
              }}
              placeholder={t('ai:placeholder')}
              className="max-h-36 min-h-[56px] min-w-0 flex-1 resize-none rounded-[28px] border border-stroke-medium bg-app-bg px-5 py-3.5 text-base text-content-primary placeholder:text-content-secondary focus:border-stroke-active focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            />
            {hasText || photo ? (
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
