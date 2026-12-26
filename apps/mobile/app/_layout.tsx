import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { isPublicPath } from '@pranora/api';
import { KeyValueStorageAdapter, LocaleProvider, useLocale } from '@pranora/i18n';
import { BottomBar } from '../features/layout/BottomBar';
import { SCREEN_TITLES } from '../features/layout/screen-titles';
import { SiteHeader } from '../features/layout/SiteHeader';
import { PushTaps } from '../features/notifications/PushTaps';
import { ThemeProvider, useTheme } from '../features/theme/theme';
import { SessionProvider, useSession } from '../hooks/useSession';

const localeStorage = new KeyValueStorageAdapter(AsyncStorage);

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LocaleProvider storageAdapter={localeStorage}>
        <ThemeProvider>
          <SessionProvider>
            <AppShell />
          </SessionProvider>
        </ThemeProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}

function AppShell() {
  const { locale } = useLocale();
  const { theme, colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const isHome = pathname === '/';
  const { isAuthenticated, isLoading } = useSession();
  // Services need an account. Buttons ask for login themselves; this also covers links and signing out.
  const locked = !isAuthenticated && !isPublicPath(pathname);

  useEffect(() => {
    if (locked && !isLoading) {
      router.replace({ pathname: '/login', params: { next: pathname } } as never);
    }
  }, [locked, isLoading, pathname, router]);

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      {/* Home starts with a dark photo in both themes */}
      <StatusBar style={isHome || theme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.fill}>
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: colors.bg },
            header: ({ route, navigation, back }) => (
              <SiteHeader title={SCREEN_TITLES[route.name]?.[locale]} onBack={back && navigation.goBack} />
            ),
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
        {locked && (
          <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: colors.bg }]}>
            <ActivityIndicator color={colors.accent} />
          </View>
        )}
      </View>
      <BottomBar />
      {Platform.OS !== 'web' && <PushTaps />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { alignItems: 'center', justifyContent: 'center' },
});
