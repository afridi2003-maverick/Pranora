import React from 'react';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { AppTileGrid } from '../../components/ui';
import type { MenuItem } from '../layout/account-menu';

/** Pages of a dashboard as tiles. */
export function AdminTiles({ pages }: { pages: MenuItem[] }) {
  const { t } = useLocale();
  const router = useRouter();
  return (
    <AppTileGrid
      items={pages.map(({ route, icon, label }) => ({
        key: route,
        title: label ? t(label) : route,
        icon,
        onPress: () => router.push(route as never),
      }))}
    />
  );
}
