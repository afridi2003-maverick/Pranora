import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LocaleProvider, useLocale } from '@pranora/i18n';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';

function RootStackNavigator() {
  const { colors, isDark } = useTheme();
  const { isBangla } = useLocale();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'light'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.headerBg },
          headerTintColor: colors.headerText,
          headerTitleStyle: { fontWeight: '700', fontSize: 17 },
          headerShadowVisible: false,
          headerBackTitleVisible: false,
          gestureEnabled: true,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="emergency"
          options={{
            presentation: 'modal',
            title: isBangla ? 'জরুরি সহায়তা' : 'Emergency SOS',
            headerStyle: { backgroundColor: colors.emergency },
          }}
        />
        <Stack.Screen
          name="book"
          options={{
            presentation: 'modal',
            title: isBangla ? 'অ্যাপয়েন্টমেন্ট বুকিং' : 'Book Appointment',
          }}
        />
        <Stack.Screen
          name="rescue/report"
          options={{
            presentation: 'modal',
            title: isBangla ? 'উদ্ধার রিপোর্ট' : 'Rescue Report',
          }}
        />
        <Stack.Screen
          name="(auth)/login"
          options={{
            title: isBangla ? 'লগইন' : 'Sign In',
          }}
        />
        <Stack.Screen
          name="notifications"
          options={{
            title: isBangla ? 'নোটিফিকেশন' : 'Notifications',
          }}
        />
        <Stack.Screen
          name="reminders"
          options={{
            title: isBangla ? 'রিমাইন্ডার' : 'Reminders',
          }}
        />
        <Stack.Screen
          name="bookings"
          options={{
            title: isBangla ? 'আমার বুকিং' : 'My Bookings',
          }}
        />
        <Stack.Screen
          name="medical"
          options={{
            title: isBangla ? 'মেডিকেল রেকর্ড' : 'Medical Records',
          }}
        />
        <Stack.Screen
          name="vaccination"
          options={{
            title: isBangla ? 'টিকা ও স্বাস্থ্য' : 'Vaccinations',
          }}
        />
        <Stack.Screen
          name="shop/index"
          options={{
            title: isBangla ? 'পেট শপ' : 'Pet Shop',
          }}
        />
        <Stack.Screen
          name="adoption/index"
          options={{
            title: isBangla ? 'দত্তক পোর্টাল' : 'Adoption Portal',
          }}
        />
        <Stack.Screen
          name="terms"
          options={{
            title: isBangla ? 'ব্যবহারের শর্তাবলী' : 'Terms of Service',
          }}
        />
        <Stack.Screen
          name="privacy"
          options={{
            title: isBangla ? 'গোপনীয়তা নীতি' : 'Privacy Policy',
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LocaleProvider>
          <RootStackNavigator />
        </LocaleProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
