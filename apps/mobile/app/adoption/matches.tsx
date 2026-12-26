import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  getAdopterPreferences,
  getAdoptionMatches,
  MOCK_ADOPTION_MATCHES,
  saveAdopterPreferences,
} from '@pranora/api';
import type { AdopterPreference, AdoptionMatch } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { MatchPreferencesSheet, SmartMatchList } from '../../features/adoption';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useTheme } from '../../theme/ThemeProvider';

interface MatchData {
  preferences: AdopterPreference | null;
  matches: AdoptionMatch[];
}

export default function SmartAdoptionMatchesScreen() {
  const router = useRouter();
  const { user } = useSession();
  const { colors, spacing } = useTheme();
  const [isEditing, setIsEditing] = useState(false);

  const [{ preferences, matches }, state] = useLiveData<MatchData>(
    async (client) => {
      const [preferences, matches] = await Promise.all([
        getAdopterPreferences(client, user!.id),
        getAdoptionMatches(client, user!.id, 15),
      ]);
      return { preferences, matches };
    },
    {
      empty: { preferences: null, matches: [] },
      sample: { preferences: null, matches: MOCK_ADOPTION_MATCHES },
    }
  );

  if (state.status !== 'ready') return <LoadGate state={state}>{null}</LoadGate>;

  return (
    <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.bg }}>
      <SmartMatchList
        matches={matches}
        hasPreferences={preferences !== null}
        onEditPreferences={() => setIsEditing(true)}
        onSelectMatch={(match) => router.push(`/adoption/apply/${match.listing_id}` as never)}
        onRefresh={state.refresh}
        isRefreshing={state.refreshing}
      />
      <MatchPreferencesSheet
        visible={isEditing}
        preferences={preferences}
        onClose={() => setIsEditing(false)}
        onSave={(next) => state.save((client) => saveAdopterPreferences(client, user!.id, next))}
      />
    </View>
  );
}
