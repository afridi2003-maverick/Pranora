import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SIGNUP_ROLES, signupRolesPath, type AuthApiResponse, type SignupRole } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { signUpSchema } from '@pranora/validation';
import { AuthButton, AuthField, AuthFooterLink, AuthScreen } from '../../features/auth/AuthForm';
import { OtpStep } from '../../features/auth/OtpStep';
import { Choices, Txt } from '../../features/payments/kit';
import { safeNext } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { authApi } from '../../lib/auth-api';
import { Lock, Mail, Phone, User } from '../../lib/icons';

/** Pet owner is part of every account, so it stays on. */
const ROLE_CHOICES = ['consumer', ...SIGNUP_ROLES] as const;

const EMPTY = { fullName: '', phone: '', email: '', password: '', confirmPassword: '' };
type Field = keyof typeof EMPTY;

const ERROR_KEYS: Record<Field, string> = {
  fullName: 'fullNameRequired',
  phone: 'phoneInvalid',
  email: 'emailInvalid',
  password: 'passwordWeak',
  confirmPassword: 'passwordMismatch',
};

export default function MobileSignUpScreen() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { locale, t } = useLocale();
  const { isAuthenticated } = useSession();

  const [roles, setRoles] = useState<SignupRole[]>([]);
  const rolesPath = signupRolesPath(roles);
  const [form, setForm] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState<AuthApiResponse | null>(null);

  useEffect(() => {
    if (isAuthenticated) router.replace((rolesPath ?? safeNext(next)) as never);
  }, [isAuthenticated, rolesPath, next, router]);

  const bind = (field: Field) => ({
    value: form[field],
    onChangeText: (value: string) => {
      setForm((prev) => ({ ...prev, [field]: value }));
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
      setErrorMsg(null);
    },
    error: fieldErrors[field],
  });

  const handleSubmit = async () => {
    setErrorMsg(null);
    const parsed = signUpSchema.safeParse({ ...form, locale });
    if (!parsed.success) {
      const errors: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as Field;
        errors[field] ??= t(`auth:signup.errors.${ERROR_KEYS[field]}`);
      }
      setFieldErrors(errors);
      setErrorMsg(Object.values(errors)[0] ?? null);
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    try {
      const res = await authApi().signUp(parsed.data, locale);
      if (res.success) {
        setOtpSent(res);
      } else {
        setFieldErrors(res.fieldErrors ?? {});
        setErrorMsg(res.error ?? t('auth:signup.errors.serverError'));
      }
    } catch {
      setErrorMsg(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  if (otpSent) {
    return (
      <OtpStep
        sent={otpSent}
        password={form.password}
        fullName={form.fullName.trim()}
        email={form.email.trim()}
        onBack={() => setOtpSent(null)}
      />
    );
  }

  return (
    <AuthScreen
      title={t('auth:signup.title')}
      subtitle={t('auth:signup.subtitle')}
      error={errorMsg}
      notice={next ? t('auth:login.needed') : undefined}
    >
      <Txt bold>{t('auth:signup.startLabel')}</Txt>
      <Txt size={13} tone="textSecondary">
        {t('auth:signup.startHint')}
      </Txt>
      <Choices
        options={ROLE_CHOICES.map((id) => ({ id, label: t(`dash-core:roles.${id}`) }))}
        value={['consumer', ...roles]}
        onChange={(id) => {
          if (id === 'consumer') return;
          setRoles((prev) => (prev.includes(id) ? prev.filter((role) => role !== id) : [...prev, id]));
        }}
      />
      {roles.length > 0 && (
        <Txt size={13} tone="textSecondary">
          {t('auth:signup.startNote')}
        </Txt>
      )}
      <AuthField
        label={`${t('auth:signup.fullNameLabel')} *`}
        icon={User}
        placeholder={t('auth:signup.fullNamePlaceholder')}
        autoCapitalize="words"
        autoComplete="name"
        {...bind('fullName')}
      />
      <AuthField
        label={`${t('auth:signup.phoneLabel')} *`}
        icon={Phone}
        placeholder={t('auth:signup.phonePlaceholder')}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        {...bind('phone')}
      />
      <AuthField
        label={`${t('auth:signup.emailLabel')} *`}
        icon={Mail}
        placeholder={t('auth:signup.emailPlaceholder')}
        keyboardType="email-address"
        autoComplete="email"
        {...bind('email')}
      />
      <AuthField
        label={`${t('auth:signup.passwordLabel')} *`}
        icon={Lock}
        password
        placeholder={t('auth:signup.passwordPlaceholder')}
        autoComplete="new-password"
        textContentType="newPassword"
        {...bind('password')}
      />
      <AuthField
        label={`${t('auth:signup.confirmPasswordLabel')} *`}
        icon={Lock}
        password
        placeholder={t('auth:signup.confirmPasswordPlaceholder')}
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={handleSubmit}
        {...bind('confirmPassword')}
      />
      <AuthButton
        label={t('auth:signup.submit')}
        loadingLabel={t('auth:signup.submitting')}
        loading={isLoading}
        onPress={handleSubmit}
      />
      <AuthFooterLink
        text={t('auth:signup.haveAccount')}
        link={t('auth:signup.goToLogin')}
        onPress={() => router.replace({ pathname: '/login', params: next ? { next } : {} } as never)}
      />
    </AuthScreen>
  );
}
