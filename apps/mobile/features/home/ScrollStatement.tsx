import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { useTheme } from '../theme/theme';

const TEXT = {
  bn: 'প্রাণোরা যাচাইকৃত পশু চিকিৎসক, তাৎক্ষণিক এআই পরামর্শ, জরুরি উদ্ধার এবং মানবিক দত্তকের মাধ্যমে বাংলাদেশের প্রতিটি পোষা প্রাণীর জন্য নিরাপদ ও নির্ভরযোগ্য যত্ন নিশ্চিত করে।',
  en: 'Pranora brings together verified veterinarians, instant AI guidance, urgent rescue, and humane adoption to ensure safe, reliable care for every pet in Bangladesh.',
};

/** Mission sentence whose words light up while scrolling. Progress goes from 0 to 1. */
export function ScrollStatement({ progress }: { progress: number }) {
  const { locale } = useLocale();
  const { colors } = useTheme();
  const words = TEXT[locale].split(' ');
  const lit = Math.round(progress * words.length);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.text, { color: colors.textDisabled }]}>
        <Text style={{ color: colors.text }}>{words.slice(0, lit).join(' ')}</Text>
        {lit > 0 && lit < words.length ? ' ' : ''}
        {words.slice(lit).join(' ')}
      </Text>
      {/* Invisible copy keeps the section the same height in both languages */}
      <Text style={[styles.text, styles.overlap]} aria-hidden>
        {TEXT[locale === 'bn' ? 'en' : 'bn']}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', paddingHorizontal: 16 },
  text: { width: '100%', flexShrink: 0, fontSize: 28, lineHeight: 37, fontWeight: '500', textAlign: 'center' },
  overlap: { marginLeft: '-100%', opacity: 0 },
});
