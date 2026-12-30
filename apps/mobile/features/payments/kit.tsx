import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useLocale } from '@pranora/i18n';
import { useTheme as useTokens } from '../../theme/ThemeProvider';
import { useTheme } from '../theme/theme';

/** Small building blocks shared by the payment, invoice, payout and refund screens. */

export function Page({ title, subtitle, children }: { title?: string; subtitle?: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.page}
      // Without it the first tap only closes the keyboard, also in a dialog opened from the page
      keyboardShouldPersistTaps="handled"
    >
      {title && (
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {title}
          </Text>
          <Text style={[styles.small, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
      )}
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle }, style]}>
      {children}
    </View>
  );
}

export function Txt({
  children,
  tone = 'text',
  size = 14,
  bold,
  align,
}: {
  children: React.ReactNode;
  tone?: 'text' | 'textSecondary' | 'accent' | 'dangerText';
  size?: number;
  bold?: boolean;
  align?: 'center' | 'right';
}) {
  const { colors } = useTheme();
  return (
    <Text
      style={{
        color: colors[tone],
        fontSize: size,
        lineHeight: Math.round(size * 1.5),
        fontWeight: bold ? '700' : '400',
        textAlign: align,
      }}
    >
      {children}
    </Text>
  );
}

export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Txt tone={strong ? 'text' : 'textSecondary'} size={strong ? 15 : 13} bold={strong}>
          {label}
        </Txt>
      </View>
      <View style={{ maxWidth: '60%' }}>
        <Txt tone={strong ? 'accent' : 'text'} size={strong ? 15 : 13} bold align="right">
          {value}
        </Txt>
      </View>
    </View>
  );
}

export function Btn({
  label,
  onPress,
  kind = 'primary',
  disabled,
  flex,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  flex?: boolean;
}) {
  const { colors } = useTheme();
  const look = {
    primary: { bg: colors.button, border: 'transparent', text: colors.buttonText },
    secondary: { bg: colors.elevated, border: colors.borderMedium, text: colors.text },
    danger: { bg: colors.danger, border: 'transparent', text: '#FFFFFF' },
  }[kind];
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.button,
        { backgroundColor: look.bg, borderColor: look.border, opacity: disabled ? 0.5 : 1 },
        flex && { flexGrow: 1 },
      ]}
    >
      <Text style={[styles.buttonText, { color: look.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Row of choices, used for filters and payment methods. */
export function Choices<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  /** One value, or a list when several can be chosen. */
  value: T | readonly T[];
  onChange: (id: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.choices}>
      {options.map(({ id, label }) => {
        const active = Array.isArray(value) ? value.includes(id) : id === value;
        return (
          <TouchableOpacity
            key={id}
            onPress={() => onChange(id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.choice,
              {
                backgroundColor: active ? colors.tinted : colors.card,
                borderColor: active ? colors.accent : colors.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.choiceText, { color: active ? colors.accent : colors.text }]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function Loading() {
  const { colors } = useTheme();
  return <ActivityIndicator color={colors.accent} style={{ paddingVertical: 48 }} />;
}

export function Notice({ text }: { text: string | null }) {
  const { colors } = useTheme();
  if (!text) return null;
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: colors.tinted }]}>
      <Txt size={13} bold>
        {text}
      </Txt>
    </View>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <ScrollView
          style={[styles.dialog, { backgroundColor: colors.card, borderColor: colors.borderMedium }]}
          contentContainerStyle={styles.dialogContent}
          keyboardShouldPersistTaps="handled"
        >
          <Txt size={16} bold>
            {title}
          </Txt>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const STATUS_BN: Record<string, string> = {
  requested: 'পেন্ডিং',
  pending: 'পেন্ডিং',
  processing: 'প্রসেসিং',
  completed: 'সম্পন্ন',
  processed: 'সম্পন্ন',
  rejected: 'বাতিল',
  paid: 'পরিশোধিত',
  refunded: 'রিফান্ডকৃত',
};

/** The same five looks as the status chips of the website. */
export type StatusTone = 'pending' | 'confirmed' | 'completed' | 'neutral' | 'danger';

const STATUS_TONE: Record<string, StatusTone> = {
  pending: 'pending',
  requested: 'pending',
  processing: 'pending',
  placed: 'pending',
  submitted: 'pending',
  under_review: 'pending',
  waiting: 'pending',
  confirmed: 'confirmed',
  in_progress: 'confirmed',
  serving: 'confirmed',
  shipped: 'confirmed',
  assigned: 'confirmed',
  rescue_in_progress: 'confirmed',
  approved: 'confirmed',
  available: 'confirmed',
  cancelled: 'neutral',
  cancelled_by_owner: 'neutral',
  cancelled_by_provider: 'neutral',
  no_show: 'neutral',
  expired: 'neutral',
  returned: 'neutral',
  withdrawn: 'neutral',
  duplicate: 'neutral',
  draft: 'neutral',
  rejected: 'danger',
};

/** Where something stands. The tone follows from the status unless one is given. */
export function StatusTag({ status, label, tone }: { status: string; label?: string; tone?: StatusTone }) {
  const { isBangla } = useLocale();
  const { colors: c } = useTokens();
  const look = {
    pending: { bg: c.warningSoft, line: c.warningLine, text: c.warningText },
    confirmed: { bg: c.accent, line: 'transparent', text: c.accentText },
    completed: { bg: c.accentSoft, line: c.borderStrong, text: c.accent },
    neutral: { bg: c.elevated, line: c.border, text: c.textMuted },
    danger: { bg: c.emergencySoft, line: c.dangerLine, text: c.dangerText },
  }[tone ?? STATUS_TONE[status] ?? 'completed'];
  return (
    <View style={[styles.status, { backgroundColor: look.bg, borderColor: look.line }]}>
      <Text style={[styles.statusText, { color: look.text }]}>
        {label ?? (isBangla ? STATUS_BN[status] ?? status : status.toUpperCase())}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 48, gap: 16 },
  heading: { gap: 4 },
  title: { fontSize: 24, lineHeight: 36, fontWeight: '700' },
  small: { fontSize: 15, lineHeight: 23 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  button: {
    minHeight: 48,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, lineHeight: 23, fontWeight: '600' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 48, justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 16 },
  choiceText: { fontSize: 15, lineHeight: 23, fontWeight: '600' },
  notice: { borderRadius: 12, padding: 12 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(0,0,0,0.6)' },
  dialog: { flexGrow: 0, borderWidth: 1, borderRadius: 20 },
  dialogContent: { padding: 20, gap: 14 },
  status: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  statusText: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
});
