import React from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import { AppButton, AppStateView } from '../../components/ui';
import { useAppStatus } from '../../hooks/useAppStatus';
import { useCanUseAssistant } from '../../hooks/useDashboardAccess';
import { useOpenEmergency } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { isAlwaysOpen } from '../../lib/appSettings';
import { useTheme } from '../../theme/ThemeProvider';

/** Covers a screen while the app is under maintenance or an admin has switched that part off. Admins see everything. */
export function ClosedScreen() {
  const { t, isBangla } = useLocale();
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const { isAuthenticated, isLoading, roles, rolesStatus } = useSession();
  const { settings, isOpen } = useAppStatus();
  const openEmergency = useOpenEmergency();
  const canUseAssistant = useCanUseAssistant();
  const isAi = pathname === '/assistant' || pathname === '/offline-ai';

  const isAdmin = roles.some(
    (r) => r.status === 'verified' && ['admin', 'superadmin'].includes(r.role)
  );
  // Whether this is an admin is not known yet
  const isChecking = isLoading || (isAuthenticated && rolesStatus === 'loading');
  const { enabled, message_bn, message_en } = settings.maintenance_mode;
  if (isAdmin || isChecking || isAlwaysOpen(pathname) || (!enabled && isOpen(pathname)))
    return null;

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          justifyContent: 'center',
          gap: spacing.md,
          padding: spacing.lg,
          paddingTop: insets.top,
          backgroundColor: colors.bg,
        },
      ]}
    >
      <AppStateView
        icon={enabled ? 'settings' : 'lock'}
        title={t(enabled ? 'common:closed.maintenanceTitle' : 'common:closed.featureTitle')}
        description={
          (enabled && (isBangla ? message_bn : message_en)) ||
          t(isAi && !canUseAssistant ? 'common:closed.notForShops' : 'common:closed.featureText')
        }
        actionTitle={enabled ? undefined : t('common:closed.home')}
        onAction={() => router.navigate('/')}
      />
      {/* The first aid steps for visitors are on the welcome screen, which is closed too */}
      {isAuthenticated ? (
        <AppButton title={t('common:closed.emergency')} variant="danger" onPress={openEmergency} />
      ) : (
        <AppButton
          title={t('auth:login.submit')}
          variant="outline"
          onPress={() => router.navigate('/login' as never)}
        />
      )}
    </View>
  );
}
