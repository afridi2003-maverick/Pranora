import React from 'react';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { AppTileGrid } from '../../components/ui';
import type { Tone } from '../../theme/tokens';
import type { MenuItem } from '../layout/account-menu';

/** The pages of an admin as tiles, with how much is waiting behind each. */
export function AdminTiles({
  pages,
  tone,
  badges = {},
}: {
  pages: MenuItem[];
  tone?: Tone;
  /** By route. */
  badges?: Record<string, string | undefined>;
}) {
  const { t } = useLocale();
  const router = useRouter();
  return (
    <AppTileGrid
      items={pages.map(({ route, icon, label }) => ({
        key: route,
        title: label ? t(label) : route,
        icon,
        tone,
        badge: badges[route],
        onPress: () => router.push(route as never),
      }))}
    />
  );
}
