import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { IconTile, StatGrid, type Stat } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { AppSection, type AppIconName } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { isAdminRole, USER_ROLES } from '../../lib/adminLists';
import { webApi } from '../../lib/web-api';
import { useTheme } from '../../theme/ThemeProvider';
import { ADMIN, SUPER_ADMIN } from '../layout/account-menu';
import { Card, Page, Txt } from '../payments/kit';
import { AdminTiles } from './AdminTiles';

interface Overview {
  users: number;
  users_restricted: number;
  users_by_role: Partial<Record<string, number>>;
  bookings: number;
  bookings_month: number;
  orders: number;
  orders_month: number;
  revenue: number;
  revenue_month: number;
  refunded: number;
}

/** The super admin's Home: the whole platform in numbers, their own pages, then the admin work. */
export function SuperAdminHome() {
  const { t, locale } = useLocale();
  const [data, state] = useLiveData<Overview | null>(
    (client) => webApi(client, '/api/superadmin/overview'),
    { empty: null, sample: null }
  );
  const label = (key: string) => t(`dash-admin:super.overview.${key}`);
  const money = (key: string, icon: AppIconName, amount: number): Stat => ({
    key,
    icon,
    label: label(key),
    value: formatCurrency(amount, locale),
    wide: true,
  });

  return (
    <Page title={t('dash-admin:super.title')} subtitle={t('dash-admin:super.subtitle')}>
      <LoadGate state={state}>
        {data && (
          <>
            <AppSection title={label('money')}>
              <StatGrid
                stats={[
                  money('revenueMonth', 'trending', data.revenue_month),
                  money('revenue', 'wallet', data.revenue),
                  money('refunded', 'undo', data.refunded),
                ]}
              />
              <Txt tone="textSecondary">{label('moneyNote')}</Txt>
            </AppSection>
            <AppSection title={label('activity')}>
              <Activity
                icon="calendar-check"
                counts={[
                  { label: label('bookingsMonth'), value: data.bookings_month },
                  { label: label('bookings'), value: data.bookings },
                ]}
              />
              <Activity
                icon="package"
                counts={[
                  { label: label('ordersMonth'), value: data.orders_month },
                  { label: label('orders'), value: data.orders },
                ]}
              />
            </AppSection>
            <AppSection title={label('people')}>
              <StatGrid
                stats={[
                  {
                    key: 'users',
                    icon: 'users',
                    label: label('users'),
                    value: data.users,
                    route: '/admin/users',
                  },
                  {
                    key: 'restricted',
                    icon: 'lock',
                    label: label('restricted'),
                    value: data.users_restricted,
                    tone: data.users_restricted > 0 ? 'warning' : 'default',
                  },
                ]}
              />
              <RoleBars counts={data.users_by_role} />
            </AppSection>
          </>
        )}
      </LoadGate>
      {/* Outside the numbers, so the pages open also when those fail */}
      <AppSection title={t('dash-core:menu.manage')}>
        <AdminTiles pages={SUPER_ADMIN} />
      </AppSection>
      <AppSection title={t('dash-admin:super.nav.work')}>
        <AdminTiles pages={ADMIN.filter(({ route }) => route !== '/admin/audit')} />
      </AppSection>
    </Page>
  );
}

/** This month in large, everything so far beside it. */
function Activity({
  icon,
  counts,
}: {
  icon: AppIconName;
  counts: { label: string; value: number }[];
}) {
  const { locale } = useLocale();
  const { colors, typography } = useTheme();
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <IconTile name={icon} />
      {counts.map(({ label, value }, index) => (
        <View key={label} accessible style={{ flex: 1 }}>
          <Text style={[typography.h1, { color: index === 0 ? colors.text : colors.textMuted }]}>
            {formatNumber(value, locale)}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
        </View>
      ))}
    </Card>
  );
}

/** How many people hold each role. Every bar is measured against the largest one. */
function RoleBars({ counts }: { counts: Overview['users_by_role'] }) {
  const { t, locale } = useLocale();
  const { colors } = useTheme();
  const router = useRouter();
  const roles = USER_ROLES.filter((role) => role !== 'owner').map((role) => ({
    role,
    count: counts[role] ?? 0,
  }));
  const largest = Math.max(1, ...roles.map(({ count }) => count));

  return (
    <Card style={{ gap: 4 }}>
      {roles.map(({ role, count }) => {
        const hasPage = isAdminRole(role);
        return (
          <Pressable
            key={role}
            disabled={!hasPage}
            onPress={() => router.navigate('/superadmin/admins' as never)}
            accessible
            accessibilityRole={hasPage ? 'link' : 'text'}
            style={({ pressed }) => ({
              minHeight: 48,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View style={{ width: 112 }}>
              <Txt>{t(`admin:users.role.${role}`)}</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <View
                style={{
                  width: `${(count / largest) * 100}%`,
                  height: 8,
                  borderTopRightRadius: 4,
                  borderBottomRightRadius: 4,
                  backgroundColor: colors.accent,
                }}
              />
            </View>
            <Txt size={16} bold>
              {formatNumber(count, locale)}
            </Txt>
          </Pressable>
        );
      })}
    </Card>
  );
}
