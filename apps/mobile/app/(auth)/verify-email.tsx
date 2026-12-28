import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  KeyboardAvoidingView,
  ActivityIndicator,
} from '../../features/theme/primitives';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import {
  confirmEmailVerification,
  createSupabaseClient,
  getEmailVerificationStatus,
  requestEmailVerification,
  resolvePublicSupabaseConfig,
} from '@pranora/api';
import { emailSchema } from '@pranora/validation';

export default function MobileVerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const { isBangla } = useLocale();

  const { clientOrNull, isConfigured } = useMemo(() => {
    const cfg = resolvePublicSupabaseConfig();
    return {
      isConfigured: cfg.isConfigured,
      clientOrNull: cfg.isConfigured ? createSupabaseClient(cfg.url, cfg.key) : null,
    };
  }, []);

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'input' | 'verify'>('input');
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [demoCodeHint, setDemoCodeHint] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const status = await getEmailVerificationStatus(clientOrNull);
      setIsVerified(status.emailVerified);
      if (status.email && !email) {
        setEmail(status.email);
      }
      if (status.pending) {
        setEmail(status.pending.email);
        setStep('verify');
      }
    } catch {
      // Ignore unauthenticated/offline status lookup errors
    }
  }, [clientOrNull, email]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const urlToken = typeof params.token === 'string' ? params.token.trim() : '';
    if (!urlToken) return;
    let mounted = true;

    async function verifyDeepLink() {
      setIsLoading(true);
      try {
        const res = await confirmEmailVerification(clientOrNull, { token: urlToken });
        if (!mounted) return;
        if (!res.success) {
          setErrorMsg(res.error || 'Verification link is invalid or expired.');
          return;
        }
        setIsVerified(true);
        if (res.email) setEmail(res.email);
        setInfoMsg(
          isBangla
            ? 'ইমেইল লিংকের মাধ্যমে সফলভাবে যাচাই হয়েছে!'
            : 'Email verified successfully via link!'
        );
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    void verifyDeepLink();
    return () => {
      mounted = false;
    };
  }, [params.token, clientOrNull, isBangla]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleSendCode = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) {
      setErrorMsg(
        isBangla ? 'সঠিক ইমেইল ঠিকানা দিন' : 'Enter a valid email address'
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await requestEmailVerification(clientOrNull, {
        email: parsed.data,
        purpose: 'account_email',
        locale: isBangla ? 'bn' : 'en',
      });

      if (!res.success) {
        setErrorMsg(
          res.error ||
            (isBangla
              ? 'ভেরিফিকেশন ইমেইল পাঠানো যায়নি'
              : 'Could not send verification email')
        );
        return;
      }

      setEmail(res.email || parsed.data);
      setStep('verify');
      setCountdown(60);
      setDemoCodeHint(res.demoCode ?? null);
      setInfoMsg(
        isBangla
          ? `${res.email || parsed.data} ঠিকানায় ৬ সংখ্যার কোড পাঠানো হয়েছে`
          : `6-digit code sent to ${res.email || parsed.data}`
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmCode = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (!/^\d{6}$/.test(code.trim())) {
      setErrorMsg(
        isBangla ? '৬ সংখ্যার সঠিক কোড দিন' : 'Enter a valid 6-digit code'
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await confirmEmailVerification(clientOrNull, {
        email: email.trim().toLowerCase(),
        code: code.trim(),
        purpose: 'account_email',
      });

      if (!res.success) {
        setErrorMsg(
          res.error ||
            (isBangla ? 'কোডটি সঠিক নয় বা মেয়াদ শেষ' : 'Invalid or expired code')
        );
        return;
      }

      setDemoCodeHint(null);
      setCode('');
      setStep('input');
      setIsVerified(true);
      setInfoMsg(
        isBangla
          ? 'আপনার ইমেইল সফলভাবে যাচাই হয়েছে!'
          : 'Your email has been verified!'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-green-50/50">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 justify-center px-6"
      >
        <View className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-xl font-bold text-green-900">
              {isBangla ? 'ইমেইল ভেরিফিকেশন' : 'Email Verification'}
            </Text>
            <Text
              className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                isVerified
                  ? 'bg-green-100 text-green-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {isVerified
                ? isBangla
                  ? '✓ যাচাইকৃত'
                  : '✓ Verified'
                : isBangla
                ? 'অযাচাইকৃত'
                : 'Unverified'}
            </Text>
          </View>

          {!isConfigured && (
            <View className="p-3 bg-amber-50 border border-amber-200 rounded-xl mb-3">
              <Text className="text-amber-800 text-xs">
                {isBangla
                  ? 'লোকাল ডেমো মোডে ইমেইল ভেরিফিকেশন চলছে।'
                  : 'Running in local demo mode.'}
              </Text>
            </View>
          )}

          {errorMsg && (
            <View className="p-3 bg-red-50 border border-red-200 rounded-xl mb-3">
              <Text className="text-red-700 text-xs font-semibold">{errorMsg}</Text>
            </View>
          )}

          {infoMsg && (
            <View className="p-3 bg-green-50 border border-green-200 rounded-xl mb-3">
              <Text className="text-green-800 text-xs font-semibold">{infoMsg}</Text>
            </View>
          )}

          {demoCodeHint && (
            <View className="p-3 bg-gray-50 border border-dashed border-green-400 rounded-xl mb-3">
              <Text className="text-xs text-gray-700">
                Demo OTP: <Text className="font-bold text-green-900">{demoCodeHint}</Text>
              </Text>
            </View>
          )}

          {step === 'input' ? (
            <View>
              <Text className="text-xs font-bold text-gray-700 mb-1.5">
                {isBangla ? 'ইমেইল ঠিকানা' : 'Email Address'}
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="name@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                className="border border-gray-200 rounded-xl px-4 py-3 text-base text-gray-900 bg-gray-50/50 mb-4"
              />
              <TouchableOpacity
                onPress={() => void handleSendCode()}
                disabled={isLoading}
                className="w-full py-3.5 bg-green-700 rounded-xl items-center"
                activeOpacity={0.8}
              >
                {isLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-white font-bold text-base">
                    {isBangla ? 'কোড পাঠান' : 'Send Verification Code'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(toAsciiDigits(t).replace(/\D/g, ''))}
                maxLength={6}
                placeholder="••••••"
                keyboardType="number-pad"
                className="border border-gray-200 rounded-xl px-4 py-3 text-center text-2xl font-bold tracking-widest text-gray-900 bg-gray-50/50 mb-4"
              />
              <TouchableOpacity
                onPress={() => void handleConfirmCode()}
                disabled={isLoading}
                className="w-full py-3.5 bg-green-700 rounded-xl items-center"
                activeOpacity={0.8}
              >
                {isLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-white font-bold text-base">
                    {isBangla ? 'যাচাই করুন' : 'Verify Email'}
                  </Text>
                )}
              </TouchableOpacity>
              <View className="items-center mt-4">
                {countdown > 0 ? (
                  <Text className="text-xs text-gray-500">
                    {isBangla ? `${countdown} সেকেন্ড পর` : `Resend in ${countdown}s`}
                  </Text>
                ) : (
                  <TouchableOpacity onPress={() => void handleSendCode()}>
                    <Text className="text-xs text-green-700 font-bold">
                      {isBangla ? 'আবার কোড পাঠান' : 'Resend Code'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          <TouchableOpacity
            onPress={() => router.back()}
            className="mt-5 items-center"
          >
            <Text className="text-xs text-gray-500 font-semibold">
              {isBangla ? '← ফিরে যান' : '← Go Back'}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
