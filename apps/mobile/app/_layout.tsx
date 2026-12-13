import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LocaleProvider, useLocale } from '@pranora/i18n';

function MobileBottomBar() {
  const { isBangla } = useLocale();
  const pathname = usePathname() || '/';
  const router = useRouter();

  const getActiveId = () => {
    if (pathname.startsWith('/pets')) return 'pets';
    if (pathname.startsWith('/clinics') || pathname.startsWith('/map')) return 'clinics';
    if (
      pathname.startsWith('/services') ||
      pathname.startsWith('/bookings') ||
      pathname.startsWith('/shop') ||
      pathname.startsWith('/training') ||
      pathname.startsWith('/sitting') ||
      pathname.startsWith('/online-consult') ||
      pathname.startsWith('/pet-taxi')
    ) {
      return 'services';
    }
    return 'home';
  };

  const activeId = getActiveId();

  const leftItems = [
    { id: 'home', route: '/', icon: '🏠', label: isBangla ? 'হোম' : 'Home' },
    { id: 'pets', route: '/pets', icon: '🐾', label: isBangla ? 'প্রাণী' : 'Pets' },
  ];

  const rightItems = [
    { id: 'clinics', route: '/map', icon: '🏥', label: isBangla ? 'ক্লিনিক' : 'Clinics' },
    { id: 'services', route: '/services', icon: '✨', label: isBangla ? 'সেবা' : 'Services' },
  ];

  return (
    <View style={styles.barWrap}>
      <View style={styles.bar}>
        {leftItems.map((item) => {
          const active = activeId === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => router.push(item.route as never)}
              style={styles.tabItem}
              activeOpacity={0.75}
            >
              <Text style={styles.tabIcon}>{item.icon}</Text>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}

        {/* Center SOS FAB matching Web BottomNav */}
        <View style={styles.fabSlot}>
          <TouchableOpacity
            onPress={() => router.push('/emergency' as never)}
            style={styles.fab}
            activeOpacity={0.85}
            accessibilityLabel={isBangla ? 'জরুরি সেবা' : 'Emergency Help'}
          >
            <Text style={styles.fabIcon}>🚨</Text>
          </TouchableOpacity>
        </View>

        {rightItems.map((item) => {
          const active = activeId === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => router.push(item.route as never)}
              style={styles.tabItem}
              activeOpacity={0.75}
            >
              <Text style={styles.tabIcon}>{item.icon}</Text>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function WhitePawLogo({ size = 28 }: { size?: number }) {
  const s = size / 28;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 8 * s,
        backgroundColor: '#256E4C',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: 18 * s, height: 16 * s, position: 'relative' }}>
        <View style={{ position: 'absolute', left: 1 * s, top: 3.5 * s, width: 3.6 * s, height: 4.8 * s, borderRadius: 2 * s, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', left: 5.2 * s, top: 0.5 * s, width: 3.6 * s, height: 5 * s, borderRadius: 2 * s, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', right: 5.2 * s, top: 0.5 * s, width: 3.6 * s, height: 5 * s, borderRadius: 2 * s, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', right: 1 * s, top: 3.5 * s, width: 3.6 * s, height: 4.8 * s, borderRadius: 2 * s, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', left: 4 * s, bottom: 0.5 * s, width: 10 * s, height: 7.5 * s, borderRadius: 5 * s, backgroundColor: '#FFFFFF' }} />
      </View>
    </View>
  );
}

export default function RootLayout() {
  return (
    <LocaleProvider>
      <StatusBar style="light" />
      <View style={styles.root}>
        <View style={styles.stackWrap}>
          <Stack
            screenOptions={{
              headerStyle: {
                backgroundColor: '#2F7B53',
              },
              headerTintColor: '#FFFFFF',
              headerTitleStyle: {
                fontWeight: 'bold',
              },
            }}
          >
            <Stack.Screen
              name="index"
              options={{
                headerTitle: () => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <WhitePawLogo size={26} />
                    <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700' }}>
                      প্রাণোরা · Pranora
                    </Text>
                  </View>
                ),
              }}
            />
          </Stack>
        </View>
        <MobileBottomBar />
      </View>
    </LocaleProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FBF9',
  },
  stackWrap: {
    flex: 1,
  },
  barWrap: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E3EAE5',
    paddingBottom: Platform.OS === 'ios' ? 22 : 8,
    paddingTop: 6,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 54,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabIcon: {
    fontSize: 18,
    lineHeight: 22,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#5A6B60',
  },
  tabLabelActive: {
    color: '#2F7B53',
    fontWeight: '700',
  },
  fabSlot: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#2F7B53',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -26,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  fabIcon: {
    fontSize: 22,
  },
});
