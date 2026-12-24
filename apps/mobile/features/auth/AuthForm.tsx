import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
} from 'react-native';
import { useLocale } from '@pranora/i18n';
import { CircleAlert, Eye, EyeOff, type LucideIcon } from '../../lib/icons';
import { useTheme } from '../theme/theme';

/** Page frame shared by login, sign up and the OTP step. Same layout as the web AuthCard. */
export function AuthScreen({
  title,
  subtitle,
  error,
  notice,
  children,
}: {
  title: string;
  subtitle: string;
  error: string | null;
  /** Why the visitor was sent here. */
  notice?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.bg }}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.paw}>🐾</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.accent }]}>
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
          {notice && !error && (
            <Text style={[styles.notice, { color: colors.text, backgroundColor: colors.tinted }]}>{notice}</Text>
          )}
          {error && (
            <View
              accessibilityRole="alert"
              style={[styles.error, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
            >
              <CircleAlert size={16} color={colors.dangerText} />
              <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text>
            </View>
          )}
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface AuthFieldProps extends TextInputProps {
  label: string;
  icon?: LucideIcon;
  error?: string;
  /** Hides the text and adds a show/hide button. */
  password?: boolean;
}

export function AuthField({ label, icon: Icon, error, password, style, ...input }: AuthFieldProps) {
  const { colors } = useTheme();
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  const Toggle = visible ? EyeOff : Eye;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          { backgroundColor: colors.card, borderColor: error ? colors.danger : colors.borderMedium },
        ]}
      >
        {Icon && <Icon size={16} color={colors.textSecondary} />}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.textDisabled}
          secureTextEntry={password && !visible}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: colors.text }, style]}
          {...input}
        />
        {password && (
          <TouchableOpacity
            onPress={() => setVisible((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={visible ? t('auth:signup.hidePassword') : t('auth:signup.showPassword')}
            hitSlop={10}
          >
            <Toggle size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>
      {error && <Text style={[styles.fieldError, { color: colors.dangerText }]}>{error}</Text>}
    </View>
  );
}

export function AuthButton({
  label,
  loadingLabel,
  loading,
  onPress,
}: {
  label: string;
  loadingLabel: string;
  loading: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      activeOpacity={0.85}
      style={[styles.button, { opacity: loading ? 0.7 : 1 }]}
    >
      {loading && <ActivityIndicator size="small" color="#FFFFFF" />}
      <Text style={styles.buttonText}>{loading ? loadingLabel : label}</Text>
    </TouchableOpacity>
  );
}

export function AuthFooterLink({ text, link, onPress }: { text: string; link: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.footer, { borderTopColor: colors.borderSubtle }]}>
      <Text style={[styles.footerText, { color: colors.textSecondary }]}>{text}</Text>
      <TouchableOpacity onPress={onPress} accessibilityRole="link" hitSlop={8}>
        <Text style={[styles.footerText, styles.footerLink, { color: colors.accent }]}>{link}</Text>
      </TouchableOpacity>
    </View>
  );
}

// Browsers draw their own focus box inside the field; native apps ignore this
const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  notice: { fontSize: 13, lineHeight: 21, padding: 12, borderRadius: 12, overflow: 'hidden' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 16, paddingVertical: 32 },
  paw: { fontSize: 36, lineHeight: 46, textAlign: 'center' },
  title: { fontSize: 24, lineHeight: 34, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 4, marginBottom: 20 },
  card: { borderRadius: 20, borderWidth: 1, padding: 24, gap: 16 },
  error: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  errorText: { flex: 1, fontSize: 14, lineHeight: 21 },
  field: { gap: 6 },
  label: { fontSize: 14, lineHeight: 21, fontWeight: '500' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 10, ...noWebOutline },
  fieldError: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
  button: {
    backgroundColor: '#2F6B45',
    minHeight: 48,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  buttonText: { color: '#FFFFFF', fontSize: 16, lineHeight: 24, fontWeight: '600' },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 16,
  },
  footerText: { fontSize: 14, lineHeight: 21 },
  footerLink: { fontWeight: '600' },
});
