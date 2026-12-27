import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { formatDuration, useLocale } from '@pranora/i18n';
import { getCallHistory, type CallHistoryItem, type CallType } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppCard, AppScreen, AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { formatVisitTime } from '../../lib/booking';
import { Mic, Video } from '../../lib/icons';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';
import { StatusTag } from '../payments/kit';

const FILTERS = [
  { id: 'all', label: 'filterAll' },
  { id: 'audio', label: 'filterAudio' },
  { id: 'video', label: 'filterVideo' },
] as const;

/** The signed-in person's past calls, as an owner or as a vet. */
export function CallHistoryScreen() {
  const { t, locale, isBangla } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const [filter, setFilter] = useState<'all' | CallType>('all');
  const [items, state] = useLiveData<CallHistoryItem[]>(
    (client) =>
      getCallHistory(client, { call_type: filter === 'all' ? undefined : filter, limit: 20, offset: 0 }),
    { empty: [], sample: [], deps: [filter] }
  );

  return (
    <AppScreen refreshing={state.refreshing} onRefresh={state.refresh}>
      <Text style={{ ...typography.body, color: colors.textMuted }}>{t('calls:history.subtitle')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {FILTERS.map(({ id, label }) => (
          <ChoiceChip
            key={id}
            label={t(`calls:history.${label}`)}
            isSelected={id === filter}
            onPress={() => setFilter(id)}
          />
        ))}
      </View>
      <LoadGate state={state}>
        {items.length === 0 && (
          <AppStateView
            icon="video"
            title={t('calls:history.empty')}
            description={t('calls:history.emptyDesc')}
          />
        )}
        {items.map((item) => {
          const Icon = item.callType === 'video' ? Video : Mic;
          const name =
            (isBangla ? item.otherNameBn : item.otherNameEn) ||
            item.otherNameEn ||
            item.otherNameBn ||
            item.otherParticipantName ||
            t('booking:consult.callName');
          const length = item.durationSeconds
            ? item.durationSeconds < 60
              ? t('calls:history.underMinute')
              : formatDuration(Math.round(item.durationSeconds / 60), locale)
            : null;
          return (
            <AppCard key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Icon size={22} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...typography.body, fontWeight: '700', color: colors.text }}>{name}</Text>
                <Text style={{ ...typography.body, color: colors.textMuted }}>
                  {[
                    t(item.callType === 'video' ? 'calls:room.titleVideo' : 'calls:room.titleAudio'),
                    formatVisitTime(item.createdAt, locale),
                    length,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <StatusTag status={item.status} label={t(`calls:history.${item.status}`)} />
            </AppCard>
          );
        })}
      </LoadGate>
    </AppScreen>
  );
}
