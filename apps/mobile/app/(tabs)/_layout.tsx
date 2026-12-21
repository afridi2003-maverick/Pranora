import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import { useTheme } from '../../theme/ThemeProvider';
import { AppIcon } from '../../components/ui';

export default function TabsLayout() {
  const { colors, isDark } = useTheme();
  const { isBangla, toggleLocale } = useLocale();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const HeaderActions = () => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 12 }}>
      <Pressable
        onPress={toggleLocale}
        accessibilityRole="button"
        accessibilityLabel={isBangla ? 'Switch to English' : 'বাংলায় দেখুন'}
        style={({ pressed }) => ({
          minWidth: 44,
          minHeight: 34,
          paddingHorizontal: 10,
          borderRadius: 999,
          backgroundColor: 'rgba(255,255,255,0.16)',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
          {isBangla ? 'EN' : 'বাং'}
        </Text>
      </Pressable>

      <Pressable
        onPress={() => router.push('/emergency' as never)}
        accessibilityRole="button"
        accessibilityLabel={isBangla ? 'জরুরি সহায়তা' : 'Emergency SOS'}
        style={({ pressed }) => ({
          minHeight: 34,
          paddingHorizontal: 12,
          borderRadius: 999,
          backgroundColor: colors.emergency,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <AppIcon name="emergency" size={14} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
          {isBangla ? 'জরুরি' : 'SOS'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.headerBg,
        },
        headerTintColor: colors.headerText,
        headerTitleStyle: { fontWeight: '700', fontSize: 17 },
        headerShadowVisible: false,
        headerRight: () => <HeaderActions />,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 58 + Math.max(insets.bottom, 8),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: isBangla ? 'হোম' : 'Home',
          headerTitle: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  backgroundColor: isDark ? colors.accentSoft : 'rgba(255,255,255,0.18)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="paw" size={16} color="#FFFFFF" />
              </View>
              <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700' }}>
                {isBangla ? 'প্রাণোরা' : 'Pranora'}
              </Text>
            </View>
          ),
          tabBarIcon: ({ color }) => <AppIcon name="home" size={22} color={color} />,
        }}
      />

      <Tabs.Screen
        name="pets"
        options={{
          title: isBangla ? 'পোষা প্রাণী' : 'Pets',
          tabBarIcon: ({ color }) => <AppIcon name="paw" size={22} color={color} />,
        }}
      />

      <Tabs.Screen
        name="map"
        options={{
          title: isBangla ? 'ক্লিনিক' : 'Clinics',
          tabBarIcon: ({ color }) => <AppIcon name="clinic" size={22} color={color} />,
        }}
      />

      <Tabs.Screen
        name="assistant"
        options={{
          title: isBangla ? 'AI ভেট' : 'AI Vet',
          tabBarIcon: ({ color }) => <AppIcon name="sparkles" size={22} color={color} />,
        }}
      />

      <Tabs.Screen
        name="services"
        options={{
          title: isBangla ? 'সেবাসমূহ' : 'Services',
          tabBarIcon: ({ color }) => <AppIcon name="services" size={22} color={color} />,
        }}
      />
    </Tabs>
  );
}
