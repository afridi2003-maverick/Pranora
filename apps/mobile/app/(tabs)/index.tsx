import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { OfflineAiLink } from '../../features/ai/OfflineAiLink';
import { WelcomeScreen } from '../../features/auth/WelcomeScreen';
import { DashboardHome } from '../../features/dashboard/DashboardHome';
import { SiteHeader } from '../../features/layout/SiteHeader';
import { useTheme } from '../../features/theme/theme';
import { useSession } from '../../hooks/useSession';

/** Start of the app: visitors sign in or sign up, everyone else gets the dashboard of their role. */
export default function HomeScreen() {
  const { isAuthenticated, isLoading } = useSession();
  const { colors } = useTheme();

  if (isAuthenticated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <SiteHeader />
        <DashboardHome />
      </View>
    );
  }
  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', gap: 24, padding: 24, backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.accent} size="large" />
        {/* Without internet, checking the session can take half a minute */}
        <OfflineAiLink />
      </View>
    );
  }
  return <WelcomeScreen />;
}
