import React, { useCallback, useState, useRef } from 'react';
import { Alert, Image, Platform, Switch, Linking, type FlatList as FlatListInstance } from 'react-native';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  ActivityIndicator,
  KeyboardAvoidingView,
} from '../theme/primitives';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useLocale } from '@pranora/i18n';
import type { PetRow, AIMessageRow, AIConversationRow, EmergencyClinicPreview, ProposedBookingData, HandoffData, AssistantLink } from '@pranora/api';
import { evaluateUserMessageGuardrails, generateAssistantReply, getNearbyClinics, buildPetContextInfo, removeUnsafeAdvice, generateVoiceWaveform, formatVoiceDuration, retrieve } from '@pranora/api';
import { PetPicker } from '../pets/PetPicker';
import { useOfflineAi } from '../../hooks/useOfflineAi';
import { useOpenRoute } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { isCallSupported } from '../../lib/activeCall';
import { askOnlineAi } from '../../lib/assistant-api';
import { readAiSwitches } from '../../lib/voiceCall-api';
import type { CallLine } from '../voice-call/useVoiceCall';
import type { VoiceCallPanel } from '../voice-call/VoiceCallPanel';
import { askOfflineAi } from '../../lib/offlineAi';
import { AppButton } from '../../components/ui';
import { Camera, History, Mic, Phone, X } from '../../lib/icons';
import { photosToSend, pickPhotos, type PhotoSource } from '../../lib/photos';
import { useTheme } from '../../theme/ThemeProvider';
import { AssessmentCard } from './AssessmentCard';
import { PastChats } from './PastChats';
import { useSavedChat } from './useSavedChat';
import { useSpokenQuestion } from './useSpokenQuestion';
import { supabase } from '../../lib/supabase';

// Loaded only where the call library exists: without it, importing the panel stops the whole app
const CallPanel: typeof VoiceCallPanel | null = isCallSupported
  ? require('../voice-call/VoiceCallPanel').VoiceCallPanel
  : null;

/** Used when the phone's position is not available. */
const DHAKA_CENTER = { lat: 23.8103, lng: 90.4125 };
/** Connected to the real service, so sample clinics and simulated bookings must not appear. */
const isLive = supabase !== null;

/** The last known position, only when the user already gave permission. */
async function getKnownCoords() {
  try {
    const { granted } = await Location.getForegroundPermissionsAsync();
    const position = granted ? await Location.getLastKnownPositionAsync() : null;
    return position ? { lat: position.coords.latitude, lng: position.coords.longitude } : null;
  } catch {
    return null;
  }
}

export interface AIChatScreenProps {
  pets?: PetRow[];
  selectedPet?: PetRow | null;
  onSelectPet?: (pet: PetRow) => void;
  conversation?: AIConversationRow | null;
  initialMessages?: AIMessageRow[];
}

export function AIChatScreen({
  pets = [],
  selectedPet: initialSelectedPet = null,
  onSelectPet: propOnSelectPet,
  initialMessages = [],
}: AIChatScreenProps) {
  const router = useRouter();
  const openRoute = useOpenRoute();
  const { colors } = useTheme();
  const { t, locale, isBangla } = useLocale();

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
  const [isOfflineThinking, setIsOfflineThinking] = useState(false);
  /** Answers that came from the model on the phone. */
  const [offlineIds, setOfflineIds] = useState<string[]>([]);
  // Goes up with every new chat, so that a late answer does not land in the wrong one
  const chatNumber = useRef(0);
  const { isAuthenticated } = useSession();
  const { activeModel } = useOfflineAi();
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const flatListRef = useRef<FlatListInstance>(null);
  const [canCall, setCanCall] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const [isCalling, setIsCalling] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [canSave, setCanSave] = useState(false);
  const saver = useSavedChat(messages, canSave);
  /** The photo for the next question, by its address on the phone. */
  const [photo, setPhoto] = useState<string | null>(null);
  /** Goes along with later questions too, so that they can be about the same photo. */
  const lastPhoto = useRef<string | null>(null);

  // Asked again on every visit, because the switch can change while the app stays open
  useFocusEffect(
    useCallback(() => {
      if (!isLive || !isAuthenticated) {
        setCanCall(false);
        setCanListen(false);
        setCanSave(false);
        return undefined;
      }
      let current = true;
      void readAiSwitches().then((isOn) => {
        if (!current) return;
        setCanCall(isOn.canCall);
        setCanListen(isOn.canListen);
        setCanSave(isOn.canSave);
      });
      return () => {
        current = false;
      };
    }, [isAuthenticated])
  );

  const handleSelectPet = (pet: PetRow) => {
    setSelectedPet(pet);
    if (propOnSelectPet) propOnSelectPet(pet);
  };

  // Added to what is already typed, so that the person can read and change it before sending
  const mic = useSpokenQuestion(
    (text) => setInputContent((old) => `${old} ${text}`.trim().slice(0, 1500)),
    (problem) => Alert.alert(t(`ai:mic.${problem}`))
  );

  /** Shows the advice at once, then adds real clinics when they arrive. */
  const addClinics = async (message: AIMessageRow) => {
    if (!supabase || (!message.emergency_flag && !message.handoff_data)) return;
    try {
      const coords = await getKnownCoords();
      const rows = await getNearbyClinics(supabase, {
        ...(coords ?? DHAKA_CENTER),
        radiusM: 30000,
        emergency: message.emergency_flag,
        limit: 3,
      });
      const clinics = rows.map((c) => ({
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
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== message.id) return m;
          return m.emergency_flag
            ? { ...m, emergency_clinics: clinics }
            : { ...m, handoff_data: m.handoff_data && { ...m.handoff_data, clinics } };
        })
      );
    } catch {
      Alert.alert(t('ai:noClinicsFound'));
    }
  };

  const choosePhoto = async (source: PhotoSource) => {
    const { photos, problem } = await pickPhotos(source, 1);
    if (problem) Alert.alert(t(problem === 'denied' ? 'common:photo.denied' : 'ai:photoUnreadable'));
    else if (photos[0]) setPhoto(photos[0]);
  };
  const askForPhoto = () =>
    Alert.alert(t('ai:photoAdd'), t('ai:photoNotice'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('common:photo.choose'), onPress: () => void choosePhoto('library') },
      { text: t('common:photo.take'), onPress: () => void choosePhoto('camera') },
    ]);

  const handleSendMessage = async (textToSend?: string, isVoice: boolean = false) => {
    const sentPhoto = photo;
    const rawText = (textToSend ?? inputContent).trim() || (sentPhoto ? t('ai:photoQuestion') : '');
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
      photo: sentPhoto,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputContent('');
    setPhoto(null);
    setIsTyping(true);

    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);

    const chat = chatNumber.current;
    const petContext = sharePetContext && selectedPet ? buildPetContextInfo(selectedPet) : null;
    const pet = petContext?.species
      ? { species: petContext.species, ageMonths: petContext.age_months ?? null }
      : null;
    const lastPendingBooking =
      [...messages].reverse().find((m) => m.proposed_booking?.status === 'pending_confirmation')
        ?.proposed_booking ?? null;
    const lang = locale === 'en' ? 'en' : 'bn';

    // The built-in answer finds emergencies at once and is the backup when no AI can answer
    const builtIn = generateAssistantReply(text, lang, petContext, lastPendingBooking, isLive);
    let answer: Partial<AIMessageRow> & { content: string } = builtIn;
    let isOffline = false;

    try {
      // With a photo, the emergency steps come first and what the photo shows follows
      const isUrgentPhoto = Boolean(sentPhoto && builtIn.emergency_flag);
      if (isUrgentPhoto) {
        const steps: AIMessageRow = {
          ...userMessage,
          ...builtIn,
          id: `ai-steps-${Date.now()}`,
          role: 'assistant',
          photo: null,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, steps]);
        void addClinics(steps);
      }
      if (sentPhoto || (!builtIn.emergency_flag && !builtIn.proposed_booking)) {
        if (sentPhoto) lastPhoto.current = sentPhoto;
        const history = messages
          .filter((m) => !/^(msg-)?welcome/.test(m.id) && m.content)
          .slice(-8)
          .map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('assistant' as const), text: m.content.slice(0, 1500) }));
        while (history[0]?.role === 'assistant') history.shift();

        const online =
          supabase && isAuthenticated
            ? await askOnlineAi(supabase, {
                text,
                locale: lang,
                pet,
                history,
                photo: lastPhoto.current ? (photosToSend([lastPhoto.current])[0]?.split(',')[1] ?? null) : null,
                photoIsNew: sentPhoto !== null,
              })
            : null;
        if (online) {
          const showClinics = online.showClinics && !online.emergency;
          answer = {
            content: online.reply,
            assessment: online.assessment,
            links: online.links,
            emergency_flag: online.emergency && !isUrgentPhoto,
            handoff_flag: showClinics,
            handoff_data: showClinics ? { reason: 'uncertain', clinics: [] } : null,
          };
        } else if (sentPhoto) {
          // The model on the phone and the built-in answers cannot see it
          answer = { content: t('ai:photoFailed') };
        } else if (activeModel && !builtIn.handoff_flag && !builtIn.links?.length) {
          // Questions about medicine, a vet or the app keep their checked built-in answers
          setIsOfflineThinking(true);
          const reply = await askOfflineAi({
            text,
            locale: lang,
            pet,
            history,
            knowledge: retrieve(text, lang)?.passage.text,
          });
          if (reply) {
            answer = { content: reply };
            isOffline = true;
          }
        }
      }
    } catch {
      // The built-in answer is shown instead, but it knows nothing about a photo
      if (sentPhoto) answer = { content: t('ai:photoFailed') };
    }
    if (chatNumber.current !== chat) return;

    const assistantMessage: AIMessageRow = {
      id: `ai-${Date.now()}`,
      conversation_id: 'conv-active',
      role: 'assistant',
      is_voice: isVoice,
      emergency_flag: false,
      handoff_flag: false,
      emergency_clinics: null,
      proposed_booking: null,
      handoff_data: null,
      links: null,
      created_at: new Date().toISOString(),
      ...answer,
    };
    if (isOffline) setOfflineIds((ids) => [...ids, assistantMessage.id]);
    setMessages((prev) => [...prev, assistantMessage]);
    void addClinics(assistantMessage);
    setIsTyping(false);
    setIsOfflineThinking(false);

    if (isVoice) {
      setPlayingMessageId(assistantMessage.id);
      setTimeout(() => setPlayingMessageId(null), 4000);
    }
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 150);
  };

  /** Leaves the open chat, so that a late answer or an old photo does not reach the next one. */
  const leaveChat = () => {
    chatNumber.current += 1;
    setIsTyping(false);
    setIsOfflineThinking(false);
    setPhoto(null);
    lastPhoto.current = null;
  };

  const startNewChat = () => {
    leaveChat();
    saver?.startNew();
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
  };

  const openChat = (id: string, past: AIMessageRow[]) => {
    leaveChat();
    saver?.open(id, past);
    setMessages(past);
    setIsHistoryOpen(false);
  };

  /** Adds what was said to the chat, so that the written answers know it too. */
  const closeCall = (lines: CallLine[]) => {
    setIsCalling(false);
    const said = lines
      .map(({ who, text }, index): AIMessageRow => ({
        id: `call-${Date.now()}-${index}`,
        conversation_id: 'conv-active',
        role: who === 'user' ? 'user' : 'assistant',
        content: who === 'user' ? text.trim().slice(0, 1500) : removeUnsafeAdvice(text),
        is_voice: false,
        emergency_flag: false,
        handoff_flag: false,
        emergency_clinics: null,
        proposed_booking: null,
        handoff_data: null,
        created_at: new Date().toISOString(),
      }))
      .filter((message) => message.content);
    // An emergency also gets the written steps and the nearest clinics
    const language = locale === 'en' ? 'en' : 'bn';
    const urgent = lines.find((l) => l.who === 'user' && evaluateUserMessageGuardrails(l.text, language).emergency);
    if (urgent) {
      const { content, handoff_flag } = generateAssistantReply(urgent.text, language, null, null, isLive);
      const advice: AIMessageRow = {
        id: `ai-${Date.now()}`,
        conversation_id: 'conv-active',
        role: 'assistant',
        content,
        is_voice: false,
        emergency_flag: true,
        handoff_flag,
        emergency_clinics: null,
        proposed_booking: null,
        handoff_data: null,
        created_at: new Date().toISOString(),
      };
      said.push(advice);
      void addClinics(advice);
    }
    setMessages((prev) => [...prev, ...said]);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 150);
  };

  const quickPrompts = [
    { label: t('ai:promptServices'), query: t('ai:promptServices') },
    { label: t('ai:quickHandoffBtn'), query: isBangla ? 'আমি একজন বিশেষজ্ঞ পশু চিকিৎসক বা সাপোর্টের সাথে সরাসরি কথা বলতে চাই' : 'I want to speak with a veterinary specialist or support agent directly' },
    { label: t('ai:bookingHelp'), query: isBangla ? 'একজন পশু চিকিৎসকের অ্যাপয়েন্টমেন্ট বুক করতে সাহায্য করুন' : 'Help me book an appointment with a vet' },
    { label: t('ai:promptFood'), query: isBangla ? 'আমার পোষা প্রাণীর জন্য কোন খাবার নিরাপদ ও পুষ্টিকর?' : 'What food is safe and healthy for my pet?' },
    { label: t('ai:promptVaccine'), query: isBangla ? 'পোষা প্রাণীর প্রাথমিক ভ্যাকসিন রুটিন কেমন হয়?' : 'What is the standard vaccination schedule for pets?' },
    { label: t('ai:promptGrooming'), query: isBangla ? 'কত দিন পর পর লোম ব্রাশ ও গোসল করানো উচিত?' : 'How often should I groom and bathe my pet?' },
    { label: t('ai:promptEmergencyTest'), query: isBangla ? 'আমার বিড়ালের শ্বাসকষ্ট হচ্ছে ও বিষাক্ত কিছু খেয়েছে' : 'My cat has breathing difficulty and ate something toxic' },
  ];

  const renderEmergencyClinicCards = (clinics: EmergencyClinicPreview[]) => (
    <View className="mt-3 pt-2 border-t border-red-200">
      <Text className="text-red-800 font-bold text-xs mb-2">
        🏥 {t('ai:emergencyNearbyTitle')}
      </Text>
      {clinics.map((clinic) => (
        <View
          key={clinic.locationId}
          className="bg-white border border-red-200 rounded-xl p-3 mb-2"
        >
          <Text className="text-sm font-bold text-gray-900" numberOfLines={1}>
            {isBangla ? clinic.nameBn : clinic.nameEn}
          </Text>
          <Text className="text-xs text-gray-600 mt-0.5" numberOfLines={1}>
            {isBangla ? clinic.addressBn : clinic.addressEn}
          </Text>
          <Text className="text-xs text-red-600 font-semibold mt-0.5">
            {clinic.distanceKm ? `📍 ${clinic.distanceKm} ` : ''}{clinic.is24h ? (isBangla ? '• ২৪/৭ খোলা' : '• Open 24/7') : ''}
          </Text>

          <View className="flex-row gap-2 mt-2">
            {clinic.phone && (
              <TouchableOpacity
                onPress={() => Linking.openURL(`tel:${clinic.phone}`)}
                className="flex-1 bg-red-600 py-2 rounded-lg items-center"
                activeOpacity={0.8}
              >
                <Text className="text-white text-xs font-bold">
                  📞 {t('ai:emergencyCallNow')}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${clinic.lat},${clinic.lng}`)}
              className="flex-1 bg-white border border-red-400 py-2 rounded-lg items-center"
              activeOpacity={0.8}
            >
              <Text className="text-red-700 text-xs font-bold">
                🗺️ {t('ai:emergencyDirections')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </View>
  );

  const renderHandoffCard = (handoff: HandoffData) => (
    <View className="mt-3 pt-3 border-t border-blue-200 bg-blue-50/70 rounded-xl p-3 border border-blue-200">
      <View className="flex-row items-center gap-1.5 mb-1.5">
        <Text className="text-base">🩺</Text>
        <Text className="text-blue-900 font-bold text-xs flex-1">
          {t('ai:handoffCardTitle')}
        </Text>
      </View>
      <Text className="text-xs text-blue-800 leading-relaxed mb-3">
        {t('ai:handoffCardDesc')}
      </Text>

      {/* Suggested Nearby Clinics */}
      {handoff.clinics && handoff.clinics.length > 0 && (
        <View className="mb-2">
          <Text className="text-xs font-bold text-gray-800 mb-2">
            🏥 {t('ai:handoffClinicsHeader')}
          </Text>
          {handoff.clinics.map((clinic) => (
            <View
              key={clinic.locationId}
              className="bg-white border border-gray-200 rounded-lg p-2.5 mb-2"
            >
              <Text className="text-sm font-bold text-gray-900" numberOfLines={1}>
                {isBangla ? clinic.nameBn : clinic.nameEn}
              </Text>
              <Text className="text-xs text-gray-500 mt-0.5" numberOfLines={1}>
                {isBangla ? clinic.addressBn : clinic.addressEn}
              </Text>
              <Text className="text-xs text-gray-600 font-medium mt-0.5">
                {clinic.distanceKm ? `📍 ${clinic.distanceKm}` : ''}
              </Text>

              <View className="flex-row gap-2 mt-2">
                {clinic.phone && (
                  <TouchableOpacity
                    onPress={() => Linking.openURL(`tel:${clinic.phone}`)}
                    className="flex-1 bg-green-700 py-1.5 rounded-md items-center justify-center flex-row gap-1"
                    activeOpacity={0.8}
                  >
                    <Text className="text-white text-xs font-bold">
                      📞 {t('ai:handoffCallVetBtn')}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => router.push({ pathname: '/map' })}
                  className="flex-1 bg-gray-100 border border-gray-300 py-1.5 rounded-md items-center justify-center"
                  activeOpacity={0.8}
                >
                  <Text className="text-gray-700 text-xs font-semibold">
                    🗺️ {t('ai:goToMap')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Central Support Helpline */}
      <View className="bg-white border border-blue-200 rounded-lg p-2.5 mt-1">
        <Text className="text-xs font-bold text-blue-900 mb-0.5">
          📞 {t('ai:handoffSupportHeader')}
        </Text>
        <Text className="text-xs text-gray-500 mb-2">
          {handoff.support_phone ?? '+880 9612-772667'} ({t('ai:handoffSupportHours')})
        </Text>
        <TouchableOpacity
          onPress={() => Linking.openURL(`tel:${handoff.support_phone ?? '+8809612772667'}`)}
          className="bg-blue-600 py-2 rounded-lg items-center justify-center flex-row gap-1"
          activeOpacity={0.8}
        >
          <Text className="text-white text-xs font-bold">
            📞 {t('ai:handoffCallSupportBtn')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Button to explore all clinics */}
      <TouchableOpacity
        onPress={() => router.push('/clinics' as never)}
        className="mt-2.5 py-1.5 items-center justify-center"
      >
        <Text className="text-blue-700 text-xs font-semibold underline">
          🔍 {t('ai:handoffViewClinics')}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderProposedBookingCard = (booking: ProposedBookingData) => {
    if (booking.status === 'confirmed') {
      return (
        <View className="mt-3 pt-3 border-t border-green-200 bg-green-50 rounded-xl p-3 border border-green-300">
          <Text className="text-green-800 font-bold text-xs mb-1">
            ✅ {isBangla ? 'বুকিং নিশ্চিত হয়েছে' : 'Booking Confirmed'}
          </Text>
          <Text className="text-gray-900 font-bold text-sm">
            {booking.clinic_name}
          </Text>
          <Text className="text-xs text-gray-600 mt-0.5">
            {booking.service_name} • {booking.suggested_date} ({booking.suggested_time})
          </Text>
          <View className="bg-white border border-green-300 rounded-lg p-2.5 mt-2 flex-row justify-between items-center">
            <Text className="text-xs text-gray-700 font-medium">{isBangla ? 'বুকিং কোড:' : 'Booking Code:'}</Text>
            <Text className="text-sm font-black text-green-700">{booking.booking_code}</Text>
          </View>
        </View>
      );
    }

    if (booking.status === 'declined') {
      return (
        <View className="mt-3 pt-2 border-t border-gray-200">
          <Text className="text-xs text-gray-500 italic">
            ❌ {t('ai:bookingDeclined')}
          </Text>
        </View>
      );
    }

    return (
      <View className="mt-3 pt-3 border-t border-primary/30 bg-green-50/70 rounded-xl p-3 border border-green-200">
        <Text className="text-primary font-bold text-xs mb-2">
          📅 {t('ai:bookingProposedTitle')}
        </Text>
        <View className="bg-white rounded-lg p-2.5 border border-gray-200 mb-3">
          <Text className="text-xs text-gray-600 mb-1">
            <Text className="font-semibold text-gray-800">{t('ai:bookingClinic')}: </Text>
            {booking.clinic_name}
          </Text>
          <Text className="text-xs text-gray-600 mb-1">
            <Text className="font-semibold text-gray-800">{t('ai:bookingService')}: </Text>
            {booking.service_name}
          </Text>
          <Text className="text-xs text-gray-600 mb-1">
            <Text className="font-semibold text-gray-800">{t('ai:bookingDate')}: </Text>
            {booking.suggested_date} ({booking.suggested_time})
          </Text>
          {booking.price != null && (
            <Text className="text-xs text-gray-600">
              <Text className="font-semibold text-gray-800">{t('ai:bookingFee')}: </Text>
              ৳ {booking.price}
            </Text>
          )}
        </View>

        <Text className="text-xs font-semibold text-gray-700 mb-2">
          {t('ai:bookingConfirm')}
        </Text>

        <View className="flex-row gap-2">
          <TouchableOpacity
            onPress={() => handleSendMessage(isBangla ? 'হ্যাঁ, বুক করুন' : 'Yes, Confirm')}
            className="flex-1 bg-primary py-2.5 rounded-lg items-center"
            activeOpacity={0.8}
          >
            <Text className="text-white text-xs font-bold">
              {t('ai:bookingConfirmBtn')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleSendMessage(isBangla ? 'না, বাতিল' : 'No, Cancel')}
            className="bg-white border border-gray-300 py-2.5 px-3 rounded-lg items-center"
            activeOpacity={0.8}
          >
            <Text className="text-gray-700 text-xs font-semibold">
              {t('ai:bookingDeclineBtn')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View className="bg-white px-4 py-3 border-b border-gray-200">
          <View>
            <Text className="text-xl font-bold text-gray-900">
              🤖 {t('ai:pageTitle')}
            </Text>
            <Text className="text-xs text-gray-500">
              {t('ai:disclaimer')}
            </Text>
            {isLive && isAuthenticated && <Text className="text-xs text-gray-500">{t('ai:aiNotice')}</Text>}
          </View>
          {canCall && CallPanel && !isCalling && (
            <AppButton
              title={t('ai:call.open')}
              leftIcon={<Phone size={20} color={colors.accentText} />}
              disabled={isTyping}
              onPress={() => setIsCalling(true)}
              style={{ marginTop: 8 }}
            />
          )}
          {!isCalling && <View className="flex-row flex-wrap" style={{ gap: 8, marginTop: 8 }}>
            <TouchableOpacity
              onPress={() => {
                handleSendMessage(
                  isBangla
                    ? 'আমি একজন বিশেষজ্ঞ পশু চিকিৎসক বা সাপোর্টের সাথে সরাসরি কথা বলতে চাই'
                    : 'I want to speak with a veterinary specialist or support agent directly'
                );
              }}
              className="px-2.5 py-1.5 bg-blue-50 border border-blue-200 rounded-lg flex-row items-center gap-1"
            >
              <Text className="text-xs font-bold text-blue-700">
                🩺 {t('ai:quickHandoffBtn')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={startNewChat}
              className="px-2.5 py-1.5 bg-gray-100 rounded-lg"
            >
              <Text className="text-xs font-semibold text-gray-600">
                🔄 {isBangla ? 'নতুন' : 'New'}
              </Text>
            </TouchableOpacity>

            {saver && (
              <TouchableOpacity
                onPress={() => setIsHistoryOpen(true)}
                accessibilityRole="button"
                className="px-2.5 py-1.5 bg-gray-100 rounded-lg flex-row items-center gap-1"
              >
                <History size={14} color={colors.textMuted} />
                <Text className="text-xs font-semibold text-gray-600">{t('ai:history.open')}</Text>
              </TouchableOpacity>
            )}

            {isAuthenticated && (
              <TouchableOpacity
                onPress={() => router.push('/offline-ai' as never)}
                accessibilityRole="link"
                className="px-2.5 py-1.5 bg-gray-100 rounded-lg"
              >
                <Text className="text-xs font-semibold text-gray-600">⬇️ {t('ai:offline.title')}</Text>
              </TouchableOpacity>
            )}
          </View>}
        </View>

        {isHistoryOpen && (
          <PastChats
            canSave={canSave}
            onClose={() => setIsHistoryOpen(false)}
            onOpen={openChat}
            onDeleted={(id) => id === saver?.openChatId && startNewChat()}
          />
        )}

        {isCalling && CallPanel ? (
          <CallPanel
            pet={sharePetContext && selectedPet ? buildPetContextInfo(selectedPet) : null}
            onClose={closeCall}
          />
        ) : (
          <>
        {/* AI-3: Pet Context Selector & Explicit Consent Toggle */}
        <View className="bg-green-50/80 border-b border-green-200 px-4 py-2.5">
          {pets.length > 0 && (
            <PetPicker
              pets={pets}
              selectedPetId={selectedPet?.id ?? null}
              onSelectPet={handleSelectPet}
              label={isBangla ? 'যে পোষা প্রাণী সম্পর্কে জানতে চান:' : 'Select pet context:'}
            />
          )}

          <View className="flex-row items-center justify-between mt-2 pt-2 border-t border-green-200/60">
            <View className="flex-1 mr-3">
              <View className="flex-row items-center gap-1.5">
                <Text className="text-xs font-bold text-gray-800">
                  {sharePetContext ? '🔒 ' + t('ai:petContextActive') : '🛡️ ' + t('ai:petContextDisabled')}
                </Text>
              </View>
              <Text className="text-[11px] text-gray-600 mt-0.5">
                {sharePetContext
                  ? selectedPet
                    ? `${selectedPet.name} • ${selectedPet.species}${selectedPet.allergies ? ` (${isBangla ? 'অ্যালার্জি' : 'Allergies'}: ${selectedPet.allergies})` : ''}`
                    : t('ai:selectPetPrompt')
                  : isBangla
                  ? 'পোষা প্রাণীর কোনো ব্যক্তিগত তথ্য এআই এর সাথে শেয়ার করা হচ্ছে না।'
                  : 'No personal pet profile data is shared with the AI.'}
              </Text>
            </View>

            <Switch
              value={sharePetContext}
              onValueChange={setSharePetContext}
              trackColor={{ false: '#cbd5e1', true: '#16a34a' }}
              thumbColor="#ffffff"
            />
          </View>
        </View>

        {/* Message Feed */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
          renderItem={({ item }) => {
            const isUser = item.role === 'user';

            return (
              <View
                className={`mb-3 flex-row ${
                  isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isUser && (
                  <View className="w-8 h-8 rounded-full bg-primary/20 items-center justify-center mr-2 self-start mt-1">
                    <Text className="text-sm">🤖</Text>
                  </View>
                )}

                <View
                  className={`max-w-[82%] rounded-2xl px-4 py-3 ${
                    isUser
                      ? 'bg-primary text-white rounded-tr-none'
                      : item.emergency_flag
                      ? 'bg-red-50 border-2 border-red-500 rounded-tl-none'
                      : 'bg-white border border-gray-200 rounded-tl-none shadow-sm'
                  }`}
                >
                  {/* Emergency Warning Banner */}
                  {item.emergency_flag && (
                    <View className="mb-2 pb-2 border-b border-red-200">
                      <Text className="text-red-700 font-bold text-sm flex-row items-center">
                        🚨 {t('ai:emergencyBannerTitle')}
                      </Text>
                    </View>
                  )}

                  {/* AI-6: Voice Message Waveform & Audio Player */}
                  {item.is_voice && (
                    <View className={`mb-2 rounded-xl p-2.5 ${isUser ? 'bg-white/20' : 'bg-gray-100'}`}>
                      <View className="flex-row items-center justify-between mb-1.5">
                        <View className="flex-row items-center gap-1">
                          <Text className="text-xs">🎙️</Text>
                          <Text className={`text-[11px] font-bold ${isUser ? 'text-white' : 'text-gray-700'}`}>
                            {t('ai:voiceBadge')}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => {
                            if (playingMessageId === item.id) {
                              setPlayingMessageId(null);
                            } else {
                              setPlayingMessageId(item.id);
                              setTimeout(() => setPlayingMessageId(null), 3500);
                            }
                          }}
                          className={`flex-row items-center gap-1 px-2 py-0.5 rounded-full border ${
                            isUser ? 'bg-white/30 border-white/40' : 'bg-white border-gray-200'
                          }`}
                        >
                          <Text className={`text-[10px] font-semibold ${isUser ? 'text-white' : 'text-gray-700'}`}>
                            {playingMessageId === item.id
                              ? '⏹️ ' + t('ai:voiceStopAudio')
                              : '🔊 ' + t('ai:voicePlayAudio')}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Waveform Visualization */}
                      <View className="flex-row items-center gap-1 h-5 px-1">
                        {generateVoiceWaveform(14, item.id.length * 11).map((bar, i) => (
                          <View
                            key={`bar-${i}`}
                            style={{ height: Math.max(4, bar * (playingMessageId === item.id ? 20 : 12)) }}
                            className={`w-1 rounded-full ${
                              isUser
                                ? 'bg-white'
                                : playingMessageId === item.id
                                ? 'bg-primary'
                                : 'bg-gray-400'
                            }`}
                          />
                        ))}
                        <Text className={`text-[10px] ml-auto font-mono ${isUser ? 'text-white/80' : 'text-gray-500'}`}>
                          {formatVoiceDuration(playingMessageId === item.id ? 2 : 4)}
                        </Text>
                      </View>
                    </View>
                  )}

                  {item.photo && (
                    <Image
                      source={{ uri: item.photo }}
                      accessibilityLabel={t('ai:photoSent')}
                      style={{ width: 200, height: 200, borderRadius: 12, marginBottom: 8 }}
                    />
                  )}

                  <Text
                    className={`text-sm leading-5 ${
                      isUser
                        ? 'text-white'
                        : item.emergency_flag
                        ? 'text-red-900 font-medium'
                        : 'text-gray-800'
                    }`}
                  >
                    {/^(msg-)?welcome/.test(item.id) ? t('ai:greeting') : item.content}
                  </Text>

                  {offlineIds.includes(item.id) && (
                    <Text className="text-xs text-gray-500 mt-2">📴 {t('ai:offlineLabel')}</Text>
                  )}
                  {item.assessment && <AssessmentCard assessment={item.assessment} />}

                  {item.links && item.links.length > 0 && (
                    <View className="mt-3 flex-row flex-wrap gap-2">
                      {item.links.map((link: AssistantLink) => (
                        <TouchableOpacity
                          key={link.path}
                          onPress={() => openRoute(link.path)}
                          accessibilityRole="button"
                          className="bg-white border border-gray-300 px-4 py-3 rounded-lg"
                          activeOpacity={0.8}
                        >
                          <Text className="text-gray-800 text-sm font-semibold">{link.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {/* AI-2: Emergency First-Aid Tips */}
                  {item.emergency_flag && (
                    <View className="mt-3 pt-2 border-t border-red-200 bg-red-100/60 rounded-lg p-2.5">
                      <Text className="text-red-800 font-bold text-xs mb-1">
                        📋 {t('ai:emergencyFirstAidTitle')}
                      </Text>
                      <Text className="text-red-900 text-xs leading-4 mb-0.5">
                        • {t('ai:emergencyFirstAid1')}
                      </Text>
                      <Text className="text-red-900 text-xs leading-4">
                        • {t('ai:emergencyFirstAid2')}
                      </Text>
                    </View>
                  )}

                  {/* AI-2: Nearby Emergency Clinic Cards */}
                  {item.emergency_flag && item.emergency_clinics && item.emergency_clinics.length > 0 && (
                    renderEmergencyClinicCards(item.emergency_clinics)
                  )}

                  {/* AI-4: Proposed Booking Card */}
                  {item.proposed_booking && renderProposedBookingCard(item.proposed_booking)}

                  {/* Emergency Action Buttons */}
                  {item.emergency_flag && (
                    <View className="mt-3 pt-2 border-t border-red-200 gap-2">
                      <TouchableOpacity
                        onPress={() => router.push('/emergency' as never)}
                        className="w-full bg-emergency py-2.5 px-3 rounded-lg flex-row items-center justify-center"
                        activeOpacity={0.8}
                      >
                        <Text className="text-white text-xs font-bold">
                          🚨 {t('ai:viewEmergencyMap')}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => router.push({ pathname: '/map', params: { emergency: 'true' } })}
                        className="w-full bg-white border border-red-400 py-2 px-3 rounded-lg flex-row items-center justify-center"
                        activeOpacity={0.8}
                      >
                        <Text className="text-red-700 text-xs font-bold">
                          🗺️ {isBangla ? 'জরুরি ক্লিনিক ম্যাপ' : 'Emergency Map'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* AI-5: Specialist & Clinic Handoff Card */}
                  {item.handoff_flag && !item.emergency_flag && (
                    renderHandoffCard(item.handoff_data ?? { reason: 'user_requested', clinics: [] })
                  )}
                </View>

                {isUser && (
                  <View className="w-8 h-8 rounded-full bg-gray-200 items-center justify-center ml-2 self-start mt-1">
                    <Text className="text-sm">👤</Text>
                  </View>
                )}
              </View>
            );
          }}
          ListFooterComponent={
            isTyping ? (
              <View className="flex-row items-center ml-2 mb-2">
                <View className="w-8 h-8 rounded-full bg-primary/20 items-center justify-center mr-2">
                  <Text className="text-sm">🤖</Text>
                </View>
                <View className="bg-white border border-gray-200 rounded-2xl px-4 py-2.5 rounded-tl-none flex-row items-center">
                  <ActivityIndicator size="small" color="#16a34a" />
                  <Text className="text-xs text-gray-500 ml-2">
                    {t(
                      isOfflineThinking
                        ? 'ai:thinkingOffline'
                        : [...messages].reverse().find((m) => m.role === 'user')?.photo
                          ? 'ai:thinkingPhoto'
                          : 'ai:thinking'
                    )}
                  </Text>
                </View>
              </View>
            ) : null
          }
        />

        {/* Quick Question Chips */}
        <View className="bg-white border-t border-gray-200 px-3 pt-2 pb-1">
          <Text className="text-xs font-semibold text-gray-500 mb-1">
            💡 {t('ai:quickPrompts')}:
          </Text>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={quickPrompts}
            keyExtractor={(_, index) => `prompt-${index}`}
            renderItem={({ item }) => (
              <TouchableOpacity
                onPress={() => handleSendMessage(item.query)}
                className="bg-gray-100 hover:bg-gray-200 border border-gray-200 px-3 py-1.5 rounded-full mr-2 mb-1"
                activeOpacity={0.7}
              >
                <Text className="text-xs text-gray-700 font-medium">
                  {item.label}
                </Text>
              </TouchableOpacity>
            )}
          />
        </View>

        {/* Question box, photo and microphone (§8.11, AI-6) */}
        <View className="bg-white border-t border-gray-200 px-3 py-2">
          {photo && (
            <View className="flex-row items-center gap-2 mb-2">
              <Image
                source={{ uri: photo }}
                accessibilityLabel={t('ai:photoChosen')}
                style={{ width: 56, height: 56, borderRadius: 12 }}
              />
              <Text className="flex-1 text-xs text-gray-600">{t('ai:photoNotice')}</Text>
              <TouchableOpacity
                onPress={() => setPhoto(null)}
                accessibilityRole="button"
                accessibilityLabel={t('ai:photoRemove')}
                className="w-12 h-12 items-center justify-center"
              >
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>
          )}
          {mic.status !== 'idle' ? (
            <View className="flex-row items-center gap-3 bg-red-50 border border-red-300 rounded-2xl px-4 py-2">
              {mic.status === 'writing' && <ActivityIndicator size="small" color={colors.accent} />}
              <Text accessibilityLiveRegion="polite" className="flex-1 text-sm font-semibold text-red-800">
                {t(mic.status === 'writing' ? 'ai:mic.writing' : 'ai:mic.recording')}
                {mic.status === 'recording' && `  ${formatVoiceDuration(mic.seconds)}`}
              </Text>
              {mic.status === 'recording' && (
                <AppButton title={t('ai:mic.stop')} variant="danger" onPress={() => void mic.stop()} />
              )}
            </View>
          ) : (
            <View className="flex-row items-center gap-2">
              {isLive && isAuthenticated && (
                <TouchableOpacity
                  onPress={askForPhoto}
                  disabled={isTyping}
                  accessibilityRole="button"
                  accessibilityLabel={t('ai:photoAdd')}
                  className="w-12 h-12 items-center justify-center"
                >
                  <Camera size={24} color={colors.accent} />
                </TouchableOpacity>
              )}
              <TextInput
                value={inputContent}
                onChangeText={setInputContent}
                maxLength={1500}
                placeholder={t('ai:placeholder')}
                placeholderTextColor="#9ca3af"
                className="flex-1 bg-gray-100 rounded-xl px-4 py-3 text-sm text-gray-900 max-h-24"
                multiline
                onSubmitEditing={() => handleSendMessage()}
              />

              {inputContent.trim().length > 0 || photo ? (
                <TouchableOpacity
                  onPress={() => handleSendMessage()}
                  disabled={isTyping}
                  className="w-12 h-12 rounded-xl bg-primary items-center justify-center"
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={t('ai:send')}
                >
                  <Text className="text-white text-base font-bold">➤</Text>
                </TouchableOpacity>
              ) : null}

              {canListen && !inputContent.trim() && !photo && (
                <TouchableOpacity
                  onPress={() => void mic.start()}
                  disabled={isTyping}
                  className="w-14 h-14 rounded-full bg-primary/10 border-2 border-primary items-center justify-center"
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={t('ai:mic.listen')}
                >
                  <Mic size={24} color={colors.accent} />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
