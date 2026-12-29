import React, { useEffect, useState } from 'react';
import { Text, Vibration, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import { subscribeToNotifications } from '@pranora/api';
import { AppButton } from '../../components/ui';
import { useSession } from '../../hooks/useSession';
import { Video } from '../../lib/icons';
import { pushRoute } from '../../lib/pushRoute';
import { useTheme } from '../../theme/ThemeProvider';

/** After this long the other person has probably given up waiting. */
const SHOW_MS = 120_000;

interface Waiting {
  titleBn: string | null;
  titleEn: string | null;
  route: string;
}

/** Tells someone, on any screen, that the other person is already waiting in their call. */
export function IncomingCall() {
  const { t, isBangla } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();
  const { supabase, user } = useSession();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const userId = user?.id;
  const inRoom = pathname === '/calls/room';

  useEffect(() => {
    if (!supabase || !userId) return undefined;
    const stop = subscribeToNotifications(supabase, userId, ({ data, titleBn, titleEn }) => {
      const { type, consultationId, bookingId } = (data ?? {}) as Record<string, unknown>;
      if (type !== 'call_waiting') return;
      const route = `/calls/room?${consultationId ? `consult=${consultationId}` : `booking=${bookingId}`}`;
      if (pushRoute(route) !== route) return;
      setWaiting({ titleBn, titleEn, route });
      Vibration.vibrate(400);
    });
    return () => {
      stop();
      setWaiting(null);
    };
  }, [supabase, userId]);

  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setWaiting(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    if (inRoom) setWaiting(null);
  }, [inRoom, waiting]);

  if (!waiting || inRoom) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{
        position: 'absolute',
        top: insets.top + spacing.sm,
        left: spacing.md,
        right: spacing.md,
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: colors.accent,
        backgroundColor: colors.card,
        elevation: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Video size={24} color={colors.accent} />
        <Text style={{ ...typography.h3, flex: 1, color: colors.text }}>
          {(isBangla ? waiting.titleBn : waiting.titleEn) ?? t('calls:room.titleVideo')}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <AppButton
          style={{ flex: 1 }}
          title={t('calls:incoming.join')}
          onPress={() => {
            setWaiting(null);
            router.navigate(waiting.route as never);
          }}
        />
        <AppButton variant="ghost" title={t('calls:incoming.later')} onPress={() => setWaiting(null)} />
      </View>
    </View>
  );
}
