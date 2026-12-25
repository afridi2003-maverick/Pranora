'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import type { PetRow, AIMessageRow, AIConversationRow, EmergencyClinicPreview, ProposedBookingData, HandoffData } from '@pranora/api';
import { generateAssistantReply, getNearbyClinics, buildPetContextInfo, generateVoiceWaveform, formatVoiceDuration } from '@pranora/api';
import { PetPicker } from '../pets/PetPicker';
import { useSession } from '../../hooks/useSession';
import { useToast } from '../../components/ToastProvider';
import { getCurrentCoords, DHAKA_CENTER } from '../../lib/geolocation';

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
  const params = useParams();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const localeParam = (params?.locale as string) ?? 'bn';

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
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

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
          speakText(reply.content, assistantMessage.id);
        }
      } catch {
        const fallbackMsg: AIMessageRow = {
          id: `ai-err-${Date.now()}`,
          conversation_id: 'conv-active',
          role: 'assistant',
          content: isBangla
            ? 'দুঃখিত, এই মুহূর্তে উত্তর তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন বা জরুরি প্রয়োজনে সরাসরি ভেট ক্লিনিকে যোগাযোগ করুন।'
            : 'Sorry, I encountered a temporary issue generating a reply. Please try again or contact a nearby vet clinic for urgent help.',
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

  const quickPrompts = [
    { label: t('ai:promptServices'), query: t('ai:promptServices') },
    { label: t('ai:quickHandoffBtn'), query: isBangla ? 'আমি একজন বিশেষজ্ঞ পশু চিকিৎসক বা সাপোর্টের সাথে সরাসরি কথা বলতে চাই' : 'I want to speak with a veterinary specialist or support agent directly' },
    { label: t('ai:bookingHelp'), query: isBangla ? 'একজন পশু চিকিৎসকের অ্যাপয়েন্টমেন্ট বুক করতে সাহায্য করুন' : 'Help me book an appointment with a vet' },
    { label: t('ai:promptFood'), query: isBangla ? 'আমার পোষা প্রাণীর জন্য কোন খাবার নিরাপদ ও পুষ্টিকর?' : 'What food is safe and healthy for my pet?' },
    { label: t('ai:promptVaccine'), query: isBangla ? 'পোষা প্রাণীর প্রাথমিক ভ্যাকসিন রুটিন কেমন হয়?' : 'What is the standard vaccination schedule for pets?' },
    { label: t('ai:promptGrooming'), query: isBangla ? 'কত দিন পর পর লোম ব্রাশ ও গোসল করানো উচিত?' : 'How often should I groom and bathe my pet?' },
    { label: t('ai:promptEmergencyTest'), query: isBangla ? 'আমার পোষা প্রাণীর রক্তপাত হচ্ছে ও বিষাক্ত কিছু খেয়েছে' : 'My pet is bleeding and ate something toxic' },
  ];

  const renderEmergencyClinicCards = (clinics: EmergencyClinicPreview[]) => (
    <div className="mt-3 pt-3 border-t border-danger-line">
      <h4 className="text-danger font-bold text-xs mb-2 flex items-center gap-1">
        <span>🏥</span> {t('ai:emergencyNearbyTitle')}
      </h4>
      <div className="space-y-2">
        {clinics.map((clinic) => (
          <div
            key={clinic.locationId}
            className="bg-app-card border border-danger-line rounded-xl p-3 shadow-sm"
          >
            <p className="text-sm font-bold text-content-primary truncate">
              {isBangla ? clinic.nameBn : clinic.nameEn}
            </p>
            <p className="text-xs text-content-secondary mt-0.5 truncate">
              {isBangla ? clinic.addressBn : clinic.addressEn}
            </p>
            <p className="text-xs text-danger font-semibold mt-0.5">
              {clinic.distanceKm && `📍 ${clinic.distanceKm} `}{clinic.is24h ? (isBangla ? '• ২৪/৭ খোলা' : '• Open 24/7') : ''}
            </p>

            <div className="flex gap-2 mt-2">
              {clinic.phone && (
                <a
                  href={`tel:${clinic.phone}`}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-emergency-600 hover:bg-emergency-700 text-white text-xs font-bold rounded-lg transition"
                >
                  📞 {t('ai:emergencyCallNow')}
                </a>
              )}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${clinic.lat},${clinic.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-app-card border border-danger-line text-danger text-xs font-bold rounded-lg hover:bg-danger-soft transition"
              >
                🗺️ {t('ai:emergencyDirections')}
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderHandoffCard = (handoff: HandoffData) => (
    <div className="mt-3 pt-3 border-t border-stroke-medium bg-app-elevated rounded-xl p-3.5 border">
      <div className="flex items-center gap-1.5 mb-1.5">
        <span className="text-base">🩺</span>
        <h4 className="text-content-primary font-bold text-xs">
          {t('ai:handoffCardTitle')}
        </h4>
      </div>
      <p className="text-xs text-content-primary leading-relaxed mb-3">
        {t('ai:handoffCardDesc')}
      </p>

      {/* Suggested Nearby Clinics */}
      {handoff.clinics && handoff.clinics.length > 0 && (
        <div className="space-y-2 mb-3">
          <p className="text-xs font-bold text-content-primary">
            🏥 {t('ai:handoffClinicsHeader')}
          </p>
          {handoff.clinics.map((clinic) => (
            <div
              key={clinic.locationId}
              className="bg-app-card border border-stroke-subtle rounded-lg p-2.5 shadow-sm"
            >
              <p className="text-sm font-bold text-content-primary truncate">
                {isBangla ? clinic.nameBn : clinic.nameEn}
              </p>
              <p className="text-xs text-content-secondary mt-0.5 truncate">
                {isBangla ? clinic.addressBn : clinic.addressEn}
              </p>
              {clinic.distanceKm && (
                <p className="text-xs text-content-secondary font-medium mt-0.5">
                  📍 {clinic.distanceKm}
                </p>
              )}

              <div className="flex gap-2 mt-2">
                {clinic.phone && (
                  <a
                    href={`tel:${clinic.phone}`}
                    className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 bg-green-700 hover:bg-green-800 text-white text-xs font-bold rounded-md transition"
                  >
                    📞 {t('ai:handoffCallVetBtn')}
                  </a>
                )}
                <Link
                  href={`/${localeParam}/${isLive ? `clinics/${clinic.locationId}` : 'map'}`}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 bg-app-elevated hover:opacity-90 text-content-primary text-xs font-semibold rounded-md border border-stroke-medium transition"
                >
                  {isLive ? `📅 ${t('ai:bookHere')}` : `🗺️ ${t('ai:goToMap')}`}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Central Support Helpline */}
      <div className="bg-app-card border border-stroke-medium rounded-lg p-2.5">
        <p className="text-xs font-bold text-content-primary mb-0.5">
          📞 {t('ai:handoffSupportHeader')}
        </p>
        <p className="text-xs text-content-secondary mb-2">
          {handoff.support_phone ?? '+880 9612-772667'} ({t('ai:handoffSupportHours')})
        </p>
        <a
          href={`tel:${handoff.support_phone ?? '+8809612772667'}`}
          className="w-full flex items-center justify-center gap-1 px-3 py-2 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-lg transition"
        >
          📞 {t('ai:handoffCallSupportBtn')}
        </a>
      </div>

      {/* Browse All Clinics */}
      <div className="mt-2.5 text-center">
        <Link
          href={`/${localeParam}/clinics`}
          className="text-content-primary text-xs font-semibold hover:underline"
        >
          🔍 {t('ai:handoffViewClinics')}
        </Link>
      </div>
    </div>
  );

  const renderProposedBookingCard = (booking: ProposedBookingData) => {
    if (booking.status === 'confirmed') {
      return (
        <div className="mt-3 pt-3 border-t border-stroke-medium bg-app-tinted rounded-xl p-3 border shadow-sm">
          <p className="text-accent font-bold text-xs mb-1">
            ✅ {isBangla ? 'বুকিং নিশ্চিত হয়েছে' : 'Booking Confirmed'}
          </p>
          <p className="text-sm font-bold text-content-primary">
            {booking.clinic_name}
          </p>
          <p className="text-xs text-content-secondary mt-0.5">
            {booking.service_name} • {booking.suggested_date} ({booking.suggested_time})
          </p>
          <div className="bg-app-card border border-stroke-medium rounded-lg p-2.5 mt-2 flex justify-between items-center">
            <span className="text-xs text-content-primary font-medium">
              {isBangla ? 'বুকিং কোড:' : 'Booking Code:'}
            </span>
            <span className="text-sm font-black text-accent">
              {booking.booking_code}
            </span>
          </div>
        </div>
      );
    }

    if (booking.status === 'declined') {
      return (
        <div className="mt-3 pt-2 border-t border-stroke-subtle">
          <p className="text-xs text-content-secondary italic">
            ❌ {t('ai:bookingDeclined')}
          </p>
        </div>
      );
    }

    return (
      <div className="mt-3 pt-3 border-t border-primary/30 bg-app-tinted rounded-xl p-3.5 border border-stroke-medium">
        <p className="text-primary font-bold text-xs mb-2 flex items-center gap-1">
          <span>📅</span> {t('ai:bookingProposedTitle')}
        </p>

        <div className="bg-app-card rounded-lg p-3 border border-stroke-subtle mb-3 space-y-1 text-xs">
          <p className="text-content-secondary">
            <span className="font-semibold text-content-primary">{t('ai:bookingClinic')}: </span>
            {booking.clinic_name}
          </p>
          <p className="text-content-secondary">
            <span className="font-semibold text-content-primary">{t('ai:bookingService')}: </span>
            {booking.service_name}
          </p>
          <p className="text-content-secondary">
            <span className="font-semibold text-content-primary">{t('ai:bookingDate')}: </span>
            {booking.suggested_date} ({booking.suggested_time})
          </p>
          {booking.price != null && (
            <p className="text-content-secondary">
              <span className="font-semibold text-content-primary">{t('ai:bookingFee')}: </span>
              ৳ {booking.price}
            </p>
          )}
        </div>

        <p className="text-xs font-semibold text-content-primary mb-2.5">
          {t('ai:bookingConfirm')}
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handleSendMessage(isBangla ? 'হ্যাঁ, বুক করুন' : 'Yes, Confirm')}
            className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-bold text-xs rounded-xl shadow transition"
          >
            {t('ai:bookingConfirmBtn')}
          </button>

          <button
            type="button"
            onClick={() => handleSendMessage(isBangla ? 'না, বাতিল' : 'No, Cancel')}
            className="px-4 py-2 bg-app-card border border-stroke-subtle text-content-secondary hover:text-content-primary font-semibold text-xs rounded-xl transition"
          >
            {t('ai:bookingDeclineBtn')}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col h-[82vh] bg-app-card border border-stroke-subtle rounded-3xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-app-card border-b border-stroke-subtle px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-content-primary flex items-center gap-2">
            <span>🤖</span> {t('ai:pageTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-0.5">
            {t('ai:disclaimer')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              handleSendMessage(
                isBangla
                  ? 'আমি একজন বিশেষজ্ঞ পশু চিকিৎসক বা সাপোর্টের সাথে সরাসরি কথা বলতে চাই'
                  : 'I want to speak with a veterinary specialist or support agent directly'
              );
            }}
            className="!text-content-primary !border-stroke-medium"
          >
            🩺 {t('ai:quickHandoffBtn')}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setMessages([
                {
                  id: `welcome-${Date.now()}`,
                  conversation_id: 'conv-active',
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
              ]);
            }}
          >
            🔄 {isBangla ? 'নতুন চ্যাট' : 'New Chat'}
          </Button>
        </div>
      </div>

      {/* AI-3: Pet Context Selector & Explicit Consent Toggle */}
      <div className="bg-app-tinted border-b border-stroke-medium px-6 py-3">
        {pets.length > 0 && (
          <PetPicker
            pets={pets}
            selectedPetId={selectedPet?.id ?? null}
            onSelectPet={handleSelectPet}
            label={isBangla ? 'যে পোষা প্রাণী সম্পর্কে পরামর্শ চান:' : 'Select pet context:'}
            className="mb-2"
          />
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-stroke-medium">
          <div>
            <div className="text-xs sm:text-sm font-bold text-content-primary flex items-center gap-1.5">
              <span>{sharePetContext ? '🔒' : '🛡️'}</span>
              <span>{sharePetContext ? t('ai:petContextActive') : t('ai:petContextDisabled')}</span>
            </div>
            <p className="text-xs text-content-secondary mt-0.5">
              {sharePetContext
                ? selectedPet
                  ? `${selectedPet.name} • ${selectedPet.species}${selectedPet.allergies ? ` (${isBangla ? 'অ্যালার্জি' : 'Allergies'}: ${selectedPet.allergies})` : ''}`
                  : t('ai:selectPetPrompt')
                : isBangla
                ? 'পোষা প্রাণীর কোনো ব্যক্তিগত তথ্য এআই এর সাথে শেয়ার করা হচ্ছে না।'
                : 'No personal pet profile data is shared with the AI.'}
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-content-primary cursor-pointer select-none self-start sm:self-center">
            <input
              type="checkbox"
              checked={sharePetContext}
              onChange={(e) => setSharePetContext(e.target.checked)}
              className="rounded border-stroke-medium text-primary focus:ring-primary w-4 h-4 cursor-pointer"
            />
            <span className="font-semibold text-xs text-primary">{t('ai:petContextConsent')}</span>
          </label>
        </div>
      </div>

      {/* Chat Messages Feed */}
      <div tabIndex={0} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-app-bg">
        {messages.map((item) => {
          const isUser = item.role === 'user';

          return (
            <div
              key={item.id}
              className={`flex items-start gap-3 ${
                isUser ? 'justify-end' : 'justify-start'
              }`}
            >
              {!isUser && (
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-1">
                  <span className="text-sm">🤖</span>
                </div>
              )}

              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-4 shadow-sm ${
                  isUser
                    ? 'bg-green-600 text-white rounded-tr-none'
                    : item.emergency_flag
                    ? 'bg-danger-soft border-2 border-danger-line rounded-tl-none text-danger'
                    : 'bg-app-card border border-stroke-subtle rounded-tl-none text-content-primary'
                }`}
              >
                {/* Emergency Header */}
                {item.emergency_flag && (
                  <div className="mb-2 pb-2 border-b border-danger-line font-bold text-danger flex items-center gap-1.5 text-sm">
                    <span>🚨</span>
                    <span>{t('ai:emergencyBannerTitle')}</span>
                  </div>
                )}

                {/* AI-6: Voice Message Waveform & Player */}
                {item.is_voice && (
                  <div className={`mb-3 p-2.5 rounded-xl flex items-center justify-between gap-3 ${
                    isUser
                      ? 'bg-white/20'
                      : 'bg-app-elevated'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="text-sm">🎙️</span>
                      <span className={`text-xs font-bold ${isUser ? 'text-white' : 'text-content-primary'}`}>
                        {t('ai:voiceBadge')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 h-5">
                      {generateVoiceWaveform(12, item.id.length * 13).map((bar, i) => (
                        <div
                          key={`bar-${i}`}
                          style={{ height: `${Math.max(4, bar * (playingMessageId === item.id ? 20 : 12))}px` }}
                          className={`w-1 rounded-full transition-all ${
                            isUser
                              ? 'bg-app-card'
                              : playingMessageId === item.id
                              ? 'bg-primary'
                              : 'bg-content-disabled'
                          }`}
                        />
                      ))}
                      <span className={`text-[10px] font-mono ml-1 ${isUser ? 'text-white/80' : 'text-content-secondary'}`}>
                        {formatVoiceDuration(playingMessageId === item.id ? 2 : 4)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => speakText(item.content, item.id)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition border flex items-center gap-1 ${
                        isUser
                          ? 'bg-white/20 border-white/30 text-white hover:bg-white/30'
                          : 'bg-app-card border-stroke-subtle text-content-primary hover:bg-app-elevated'
                      }`}
                    >
                      {playingMessageId === item.id
                        ? `⏹️ ${t('ai:voiceStopAudio')}`
                        : `🔊 ${t('ai:voicePlayAudio')}`}
                    </button>
                  </div>
                )}

                <div className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap">
                  {/^(msg-)?welcome/.test(item.id) ? t('ai:greeting') : item.content}
                </div>

                {item.links && item.links.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.links.map((link) => (
                      <Link
                        key={link.path}
                        href={`/${localeParam}${link.path}`}
                        className="inline-flex items-center min-h-[44px] px-4 py-2 bg-app-elevated border border-stroke-medium text-content-primary text-sm font-semibold rounded-xl hover:opacity-90 transition"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}

                {/* AI-2: Emergency First-Aid Tips */}
                {item.emergency_flag && (
                  <div className="mt-3 pt-2 border-t border-danger-line bg-danger-soft rounded-lg p-3">
                    <p className="text-danger font-bold text-xs mb-1 flex items-center gap-1">
                      <span>📋</span> {t('ai:emergencyFirstAidTitle')}
                    </p>
                    <p className="text-danger text-xs leading-4 mb-1">
                      • {t('ai:emergencyFirstAid1')}
                    </p>
                    <p className="text-danger text-xs leading-4">
                      • {t('ai:emergencyFirstAid2')}
                    </p>
                  </div>
                )}

                {/* AI-2: Nearby Emergency Clinic Cards */}
                {item.emergency_flag && item.emergency_clinics && item.emergency_clinics.length > 0 && (
                  renderEmergencyClinicCards(item.emergency_clinics)
                )}

                {/* AI-4: Proposed Booking Card */}
                {item.proposed_booking && renderProposedBookingCard(item.proposed_booking)}

                {/* Emergency Action Buttons */}
                {item.emergency_flag && (
                  <div className="mt-4 pt-3 border-t border-danger-line flex flex-wrap gap-2">
                    <Link
                      href={`/${localeParam}/emergency`}
                      className="inline-flex items-center justify-center px-4 py-2 bg-emergency-600 hover:bg-emergency-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow transition"
                    >
                      🚨 {t('ai:viewEmergencyMap')}
                    </Link>
                    <Link
                      href={`/${localeParam}/map?emergency=true`}
                      className="inline-flex items-center justify-center px-4 py-2 bg-app-card border border-danger-line text-danger font-bold text-xs sm:text-sm rounded-xl hover:bg-danger-soft transition"
                    >
                      🗺️ {isBangla ? 'জরুরি ক্লিনিক ম্যাপ' : 'Emergency Map'}
                    </Link>
                  </div>
                )}

                {/* AI-5: Specialist & Clinic Handoff Card */}
                {item.handoff_flag && !item.emergency_flag && (
                  renderHandoffCard(item.handoff_data ?? { reason: 'user_requested', clinics: [] })
                )}
              </div>

              {isUser && (
                <div className="w-8 h-8 rounded-full bg-app-elevated flex items-center justify-center shrink-0 mt-1">
                  <span className="text-sm">👤</span>
                </div>
              )}
            </div>
          );
        })}

        {isTyping && (
          <div className="flex items-center gap-2 text-content-secondary text-sm">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <span className="text-sm">🤖</span>
            </div>
            <div className="bg-app-card border border-stroke-subtle rounded-2xl px-4 py-2.5 rounded-tl-none flex items-center gap-2">
              <span className="animate-spin inline-block w-4 h-4 border-2 border-primary border-t-transparent rounded-full" />
              <span className="text-xs text-content-secondary">{t('ai:thinking')}</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Questions */}
      <div className="bg-app-card border-t border-stroke-subtle px-4 sm:px-6 py-2.5">
        <div className="text-xs font-semibold text-content-secondary mb-2 flex items-center gap-1">
          <span>💡</span> {t('ai:quickPrompts')}:
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {quickPrompts.map((item, index) => (
            <button
              key={index}
              type="button"
              onClick={() => handleSendMessage(item.query)}
              className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-full bg-app-elevated hover:opacity-90 text-content-primary transition border border-stroke-subtle"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Input Bar with Push-to-Talk Mic (≥ 56px) (§8.11, AI-6) */}
      <div className="bg-app-card border-t border-stroke-subtle p-4 sm:px-6">
        {isRecording ? (
          <div className="flex items-center justify-between gap-4 bg-danger-soft border border-danger-line rounded-2xl p-3">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-emergency-600 animate-pulse" />
              <div>
                <p className="text-xs font-bold text-danger">
                  {t('ai:voiceRecording')}
                </p>
                <p className="text-[11px] text-danger font-mono">
                  {formatVoiceDuration(recordingSeconds)} • {t('ai:voiceReleaseToSend')}
                </p>
              </div>
            </div>

            {/* Tap to Stop & Send Mic Button ≥ 56px */}
            <button
              type="button"
              onClick={stopVoiceRecording}
              className="w-14 h-14 rounded-full bg-emergency-600 hover:bg-emergency-700 text-white flex items-center justify-center text-2xl shadow-lg border-2 border-danger-line animate-pulse transition cursor-pointer"
              title={t('ai:voiceReleaseToSend')}
              aria-label={t('ai:voiceReleaseToSend')}
            >
              ⏹️
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={inputContent}
              onChange={(e) => setInputContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={t('ai:placeholder')}
              className="flex-1 bg-app-bg border border-stroke-subtle rounded-2xl px-4 py-3 text-sm text-content-primary placeholder:text-content-secondary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />

            {inputContent.trim().length > 0 && (
              <Button
                onClick={() => handleSendMessage()}
                disabled={isTyping}
              >
                {t('ai:send')}
              </Button>
            )}

            {/* Tap-to-Speak Voice Mic Button (≥ 56px) */}
            <button
              type="button"
              onClick={startVoiceRecording}
              disabled={isTyping}
              className="w-14 h-14 rounded-full bg-primary/10 hover:bg-primary/20 border-2 border-primary text-primary flex items-center justify-center text-2xl transition shadow-sm shrink-0 cursor-pointer disabled:opacity-50"
              title={t('ai:voiceHoldToSpeak')}
              aria-label={t('ai:voiceHoldToSpeak')}
            >
              🎙️
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
