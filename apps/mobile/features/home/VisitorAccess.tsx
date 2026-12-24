import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FIRST_AID, SERVICE_INFO } from '@pranora/i18n';
import { useRouter } from 'expo-router';
import { Lock, Siren } from '../../lib/icons';
import { useTheme } from '../theme/theme';
import { BiText } from './BiText';
import { Pill } from './Pill';
import type { ServiceItem } from './services';

/** Sign up and log in buttons that return to the chosen service afterwards. */
export function JoinButtons({ next }: { next?: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  const open = (pathname: string) => () => router.navigate({ pathname, params: next ? { next } : {} } as never);
  return (
    <View style={styles.buttons}>
      <Pill
        bn="সাইন আপ করুন"
        en="Sign Up"
        color={colors.buttonText}
        onPress={open('/signup')}
        style={{ backgroundColor: colors.button }}
      />
      <Pill
        bn="লগইন করুন"
        en="Sign In"
        color={colors.text}
        onPress={open('/login')}
        style={{ backgroundColor: colors.elevated, borderColor: colors.borderMedium }}
      />
    </View>
  );
}

export function LockedNote() {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Lock size={16} color={colors.accent} style={styles.icon} />
      <View style={styles.grow}>
        <BiText
          block
          style={[styles.text, { color: colors.textSecondary }]}
          bn="সেবার তথ্য সবাই দেখতে পারেন। সেবা নিতে সাইন আপ বা লগইন করুন।"
          en="Anyone can read about our services. Sign up or sign in to use them."
        />
      </View>
    </View>
  );
}

export function ServiceInfoList({ items }: { items: ServiceItem[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.list}>
      {items.map((item) => {
        const Icon = item.icon;
        const info = SERVICE_INFO[item.id];
        return (
          <View key={item.id} style={styles.item}>
            <View style={[styles.round, { backgroundColor: colors.tinted }]}>
              <Icon size={16} color={colors.accent} />
            </View>
            <View style={styles.grow}>
              <BiText block style={[styles.title, { color: colors.text }]} bn={item.titleBn} en={item.titleEn} />
              <BiText
                block
                style={[styles.text, { color: colors.textSecondary }]}
                bn={info?.bn ?? item.subtitleBn}
                en={info?.en ?? item.subtitleEn}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** First aid for visitors; the emergency screen needs an account. */
export function EmergencyInfo() {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <View style={styles.row}>
        <Siren size={20} color={colors.dangerText} style={styles.icon} />
        <View style={styles.grow}>
          <BiText
            block
            style={[styles.heading, { color: colors.text }]}
            bn="জরুরি অবস্থায় প্রথমে যা করবেন"
            en="What to do first in an emergency"
          />
        </View>
      </View>
      {FIRST_AID.map((tip) => (
        <View key={tip.en} style={styles.row}>
          <Text style={[styles.text, { color: colors.dangerText }]}>•</Text>
          <View style={styles.grow}>
            <BiText block style={[styles.text, { color: colors.text }]} bn={tip.bn} en={tip.en} />
          </View>
        </View>
      ))}
      <BiText
        block
        style={[styles.text, { color: colors.textSecondary }]}
        bn="জরুরি ক্লিনিকের ম্যাপ ও উদ্ধার রিপোর্টের জন্য অ্যাকাউন্ট লাগবে।"
        en="You need an account for the emergency clinic map and rescue reports."
      />
      <JoinButtons next="/emergency" />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  icon: { marginTop: 3 },
  grow: { flex: 1, minWidth: 0 },
  text: { fontSize: 13, lineHeight: 21 },
  list: { alignSelf: 'stretch', gap: 16 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, lineHeight: 22, fontWeight: '600' },
  heading: { fontSize: 20, lineHeight: 29, fontWeight: '500' },
  card: {
    marginHorizontal: 16,
    marginBottom: 64,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(209,59,50,0.3)',
    padding: 24,
    gap: 12,
  },
});
