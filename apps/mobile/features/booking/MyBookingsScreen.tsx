import React, { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatNumber, useLocale } from '@pranora/i18n';
import { listUserBookings, type BookingDetails } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppCard, AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { formatVisitTime } from '../../lib/booking';
import { SAMPLE_BOOKINGS } from '../../lib/samples';
import { useTheme } from '../../theme/ThemeProvider';
import { BookingStatusChip } from './BookingStatusChip';

const isUpcoming = (booking: BookingDetails) => ['pending', 'confirmed', 'in_progress'].includes(booking.status);

export function MyBookingsScreen() {
  const { t, locale, isBangla } = useLocale();
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [bookings, state] = useLiveData<BookingDetails[]>((client) => listUserBookings(client), {
    empty: [],
    sample: SAMPLE_BOOKINGS,
  });

  // The list comes newest first. For coming visits the nearest one matters most.
  const lists = {
    upcoming: bookings.filter(isUpcoming).reverse(),
    past: bookings.filter((booking) => !isUpcoming(booking)),
  };

  return (
    <LoadGate state={state}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, paddingBottom: 0 }}>
          {(['upcoming', 'past'] as const).map((value) => {
            const isActive = tab === value;
            return (
              <Pressable
                key={value}
                onPress={() => setTab(value)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                style={{
                  minHeight: 48,
                  justifyContent: 'center',
                  paddingHorizontal: spacing.lg,
                  borderRadius: radius.pill,
                  backgroundColor: isActive ? colors.accent : colors.elevated,
                }}
              >
                <Text style={{ ...typography.body, fontWeight: '700', color: isActive ? colors.accentText : colors.text }}>
                  {t(`booking:${value}`)} ({formatNumber(lists[value].length, locale)})
                </Text>
              </Pressable>
            );
          })}
        </View>

        <FlatList
          data={lists[tab]}
          keyExtractor={(booking) => booking.id}
          refreshing={state.refreshing}
          onRefresh={state.refresh}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
          ListEmptyComponent={
            <AppStateView
              icon="calendar"
              title={t('booking:noBookings')}
              actionTitle={t('booking:actions.chooseClinic')}
              onAction={() => router.navigate('/clinics' as never)}
            />
          }
          renderItem={({ item }) => {
            const service = (isBangla && item.serviceNameBn) || item.serviceNameEn;
            const about = [item.petName, service].filter(Boolean).join(' · ');
            return (
              <AppCard
                onPress={() => router.push(`/bookings/${item.id}` as never)}
                accessibilityLabel={t('booking:details.open', { code: item.code })}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
                  <Text style={{ ...typography.body, flex: 1, fontWeight: '700', color: colors.text }}>
                    {(isBangla && item.clinicNameBn) || item.clinicNameEn || t('booking:summary.clinic')}
                  </Text>
                  <BookingStatusChip status={item.status} />
                </View>
                <Text style={{ ...typography.body, color: colors.text }}>{formatVisitTime(item.startsAt, locale)}</Text>
                {!!about && <Text style={{ ...typography.body, color: colors.textMuted }}>{about}</Text>}
                <Text style={{ ...typography.caption, color: colors.textMuted }}>{item.code}</Text>
              </AppCard>
            );
          }}
        />
      </View>
    </LoadGate>
  );
}
