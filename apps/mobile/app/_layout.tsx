import React from 'react';
import { StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyValueStorageAdapter, LocaleProvider, useLocale } from '@pranora/i18n';
import { BottomBar } from '../features/layout/BottomBar';
import { SCREEN_TITLES } from '../features/layout/screen-titles';
import { SiteHeader } from '../features/layout/SiteHeader';
import { ThemeProvider, useTheme } from '../features/theme/theme';
import { SessionProvider } from '../hooks/useSession';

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
  const isHome = usePathname() === '/';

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
      </View>
      <BottomBar />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
