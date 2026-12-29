import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { isPublicPath } from '@pranora/api';
import { KeyValueStorageAdapter, LocaleProvider, useLocale } from '@pranora/i18n';
import { AppIntro } from '../features/intro/AppIntro';
import { BottomBar } from '../features/layout/BottomBar';
import { ClosedScreen } from '../features/layout/ClosedScreen';
import { SCREEN_TITLES } from '../features/layout/screen-titles';
import { SiteHeader } from '../features/layout/SiteHeader';
import { IncomingCall } from '../features/calls/IncomingCall';
import { PushTaps } from '../features/notifications/PushTaps';
import { ThemeProvider, useTheme } from '../features/theme/theme';
import { AppStatusProvider } from '../hooks/useAppStatus';
import { useOfflineAi } from '../hooks/useOfflineAi';
import { SessionProvider, useSession } from '../hooks/useSession';

const localeStorage = new KeyValueStorageAdapter(AsyncStorage);

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LocaleProvider storageAdapter={localeStorage}>
        <ThemeProvider>
          <SessionProvider>
            <AppStatusProvider>
              <AppShell />
            </AppStatusProvider>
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
  const { isAuthenticated, isLoading } = useSession();
  const isWelcome = pathname === '/' && !isAuthenticated;
  const offline = useOfflineAi();
  const [introDone, setIntroDone] = useState(false);
  const endIntro = useCallback(() => setIntroDone(true), []);
  // Once per start. A link or a tapped notification goes straight to its screen.
  const showIntro = !introDone && pathname === '/';
  // Services need an account. Buttons ask for login themselves; this also covers links and signing out.
  // Without internet the session cannot be renewed, so a downloaded AI model stays usable.
  const locked =
    !isAuthenticated && !isPublicPath(pathname) && !(pathname === '/assistant' && offline.activeModel);

  const statusBar = !showIntro && (isWelcome || theme === 'dark') ? 'light' : 'dark';
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (pathname !== '/') setIntroDone(true);
  }, [pathname]);

  useEffect(() => {
    if (locked && !isLoading) {
      router.replace({ pathname: '/login', params: { next: pathname } } as never);
    }
  }, [locked, isLoading, pathname, router]);

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      {/* The welcome screen is a dark photo in both themes. Expo Router adds its own status bar and
          the last one added wins, so ours is added after it, and again on every change. */}
      {mounted && <StatusBar key={statusBar} style={statusBar} />}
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
        <ClosedScreen />
      </View>
      <BottomBar />
      {Platform.OS !== 'web' && <PushTaps />}
      <IncomingCall />
      {showIntro && <AppIntro onDone={endIntro} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { alignItems: 'center', justifyContent: 'center' },
});
