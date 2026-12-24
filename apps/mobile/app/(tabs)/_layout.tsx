import React from 'react';
import { Tabs } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { SCREEN_TITLES } from '../../features/layout/screen-titles';
import { SiteHeader } from '../../features/layout/SiteHeader';
import { useTheme } from '../../features/theme/theme';

/** Main screens stay mounted while switching. The bar itself is BottomBar in the root layout, shown on every screen. */
export default function TabsLayout() {
  const { locale } = useLocale();
  const { colors } = useTheme();

  return (
    <Tabs
      backBehavior="history"
      tabBar={() => null}
      sceneContainerStyle={{ backgroundColor: colors.bg }}
      screenOptions={{
        header: ({ route, navigation }) => (
          <SiteHeader
            title={SCREEN_TITLES[route.name]?.[locale]}
            onBack={navigation.canGoBack() ? navigation.goBack : undefined}
          />
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ headerShown: false }} />
    </Tabs>
  );
}
