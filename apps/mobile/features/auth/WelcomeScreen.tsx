import React, { useEffect, useState } from 'react';
import { ImageBackground, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FIRST_AID, useLocale } from '@pranora/i18n';
import { PawPrint, Siren } from '../../lib/icons';
import { OfflineAiLink } from '../ai/OfflineAiLink';
import { Dialog, Txt } from '../payments/kit';

const PHOTO = require('../../assets/home/adoption-duo.jpg');

/** First screen for people who are not signed in. */
export function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isBangla, toggleLocale } = useLocale();
  const { help } = useLocalSearchParams<{ help?: string }>();
  const [showHelp, setShowHelp] = useState(false);

  // The SOS button on the sign-in screens leads here
  useEffect(() => {
    if (help) setShowHelp(true);
  }, [help]);

  const closeHelp = () => {
    setShowHelp(false);
    router.setParams({ help: '' });
  };

  return (
    <ImageBackground source={PHOTO} resizeMode="cover" style={styles.fill}>
      <LinearGradient
        colors={['rgba(16,20,15,0.55)', 'rgba(16,20,15,0.2)', 'rgba(16,20,15,0.9)', '#10140F']}
        locations={[0, 0.25, 0.6, 1]}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}
      >
        <View style={styles.top}>
          <View style={styles.brand}>
            <View style={styles.logo}>
              <PawPrint size={20} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.8} />
            </View>
            <Text style={styles.brandText}>{isBangla ? 'প্রাণোরা' : 'Pranora'}</Text>
          </View>
          <TouchableOpacity onPress={() => void toggleLocale()} accessibilityRole="button" style={styles.language}>
            <Text style={styles.linkText}>{isBangla ? 'English' : 'বাংলা'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.bottom}>
          <Text accessibilityRole="header" style={styles.title}>
            {t('auth:welcome.title')}
          </Text>
          <Text style={styles.text}>{t('auth:welcome.text')}</Text>

          <TouchableOpacity
            onPress={() => router.navigate('/shop' as never)}
            accessibilityRole="button"
            activeOpacity={0.85}
            style={[styles.button, styles.primary]}
          >
            <Text style={styles.primaryText}>{t('common:orderNow')}</Text>
          </TouchableOpacity>
          <View style={styles.account}>
            {(['login', 'signup'] as const).map((page) => (
              <TouchableOpacity
                key={page}
                onPress={() => router.navigate(`/${page}` as never)}
                accessibilityRole="button"
                activeOpacity={0.85}
                style={[styles.button, styles.secondary]}
              >
                <Text style={styles.secondaryText}>{t(`auth:${page}.submit`)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <OfflineAiLink />

          <TouchableOpacity onPress={() => setShowHelp(true)} accessibilityRole="button" style={styles.help}>
            <Siren size={18} color="#FF8B84" />
            <Text style={styles.helpText}>{t('auth:welcome.firstAid')}</Text>
          </TouchableOpacity>
          <View style={styles.legal}>
            <TouchableOpacity onPress={() => router.navigate('/terms' as never)} accessibilityRole="link" hitSlop={10}>
              <Text style={styles.linkText}>{t('auth:welcome.terms')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.navigate('/privacy' as never)} accessibilityRole="link" hitSlop={10}>
              <Text style={styles.linkText}>{t('auth:welcome.privacy')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {showHelp && (
        <Dialog title={t('auth:welcome.firstAid')} onClose={closeHelp}>
          {FIRST_AID.map((tip) => (
            <Txt key={tip.en}>• {isBangla ? tip.bn : tip.en}</Txt>
          ))}
          <Txt tone="textSecondary">{t('auth:welcome.firstAidNote')}</Txt>
          <TouchableOpacity onPress={closeHelp} accessibilityRole="button" style={[styles.button, styles.primary]}>
            <Text style={styles.primaryText}>{t('auth:welcome.close')}</Text>
          </TouchableOpacity>
        </Dialog>
      )}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#10140F' },
  content: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 24, gap: 160 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#2F6B45',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: '#FFFFFF', fontSize: 18, lineHeight: 27, fontWeight: '700' },
  language: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  bottom: { gap: 14 },
  title: { color: '#FFFFFF', fontSize: 28, lineHeight: 42, fontWeight: '700' },
  text: { color: 'rgba(255,255,255,0.88)', fontSize: 15, lineHeight: 24, marginBottom: 6 },
  button: { minHeight: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primary: { backgroundColor: '#2F6B45' },
  primaryText: { color: '#FFFFFF', fontSize: 16, lineHeight: 24, fontWeight: '700' },
  account: { flexDirection: 'row', gap: 12 },
  secondary: { flex: 1, backgroundColor: '#FFFFFF' },
  secondaryText: { color: '#10140F', fontSize: 16, lineHeight: 24, fontWeight: '700', textAlign: 'center' },
  help: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  helpText: { color: '#FFFFFF', fontSize: 14, lineHeight: 21, fontWeight: '600' },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  linkText: { color: '#FFFFFF', fontSize: 13, lineHeight: 20, fontWeight: '600' },
});
