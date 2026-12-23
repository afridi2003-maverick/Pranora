import React from 'react';
import { Linking, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { useTheme } from '../theme/ThemeProvider';
import { AppButton, AppCard, AppIcon, AppScreen } from '../components/ui';

export default function EmergencyScreen() {
  const router = useRouter();
  const { isBangla } = useLocale();
  const { colors, spacing } = useTheme();

  return (
    <AppScreen edges={['bottom', 'left', 'right']}>
      {/* Emergency Banner */}
      <AppCard
        style={{
          backgroundColor: colors.emergency,
          borderColor: 'transparent',
          gap: spacing.xs,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppIcon name="emergency" size={24} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700', flex: 1 }}>
            {isBangla ? 'জরুরি ভেটেরিনারি সেবা' : 'Emergency Veterinary Help'}
          </Text>
        </View>
        <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 13.5, lineHeight: 20 }}>
          {isBangla
            ? 'প্রাণোরা জরুরি নেটওয়ার্ক: নিকটস্থ ২৪/৭ ক্লিনিক ও ট্রায়াজ সাপোর্ট'
            : 'Pranora Emergency Network: 24/7 clinics and emergency triage'}
        </Text>
      </AppCard>

      {/* Guidelines */}
      <AppCard style={{ gap: spacing.sm }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>
          {isBangla ? 'জরুরি প্রাথমিক সতর্কতা' : 'Urgent First-Aid Precautions'}
        </Text>
        <Text style={{ fontSize: 14, color: colors.textMuted, lineHeight: 21 }}>
          •{' '}
          {isBangla
            ? 'পোষা প্রাণীকে শান্ত রাখুন এবং শ্বাস চলাচলের পথ খোলা রাখুন।'
            : 'Keep your pet calm and ensure airways are unobstructed.'}
        </Text>
        <Text style={{ fontSize: 14, color: colors.textMuted, lineHeight: 21 }}>
          •{' '}
          {isBangla
            ? 'রক্তপাত হলে পরিষ্কার কাপড় দিয়ে মৃদু চাপ দিয়ে রাখুন।'
            : 'For bleeding, apply gentle direct pressure with a clean cloth.'}
        </Text>
        <Text style={{ fontSize: 14, color: colors.textMuted, lineHeight: 21 }}>
          •{' '}
          {isBangla
            ? 'চিকিৎসকের নির্দেশনা ছাড়া কোনো ওষুধ বা বমি করানোর চেষ্টা করবেন না।'
            : 'Do not administer medications or induce vomiting without vet instruction.'}
        </Text>
      </AppCard>

      {/* Hotline Card */}
      <AppCard style={{ gap: spacing.md }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted }}>
            {isBangla ? 'কেন্দ্রীয় জরুরি হটলাইন' : 'Central Emergency Hotline'}
          </Text>
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.emergency }}>
            +880 1711-223344
          </Text>
        </View>
        <AppButton
          title={isBangla ? 'এখনই কল করুন' : 'Call Emergency Hotline'}
          onPress={() => Linking.openURL('tel:+8801711223344')}
          variant="danger"
          fullWidth
          leftIcon={<AppIcon name="phone" size={18} color="#FFFFFF" />}
        />
      </AppCard>

      {/* Actions */}
      <View style={{ gap: spacing.sm }}>
        <AppButton
          title={isBangla ? 'জরুরি ক্লিনিক ম্যাপ দেখুন' : 'View Emergency Clinic Map'}
          onPress={() => router.push({ pathname: '/map', params: { emergency: 'true' } })}
          variant="primary"
          fullWidth
          leftIcon={<AppIcon name="map-pin" size={18} color={colors.accentText} />}
        />
        <AppButton
          title={isBangla ? 'ফিরে যান' : 'Go Back'}
          onPress={() => router.back()}
          variant="outline"
          fullWidth
        />
      </View>
    </AppScreen>
  );
}
