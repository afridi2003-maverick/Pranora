import React from 'react';
import { Image, Linking, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getMyServiceJobs } from '@pranora/api';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  AppButton,
  AppCard,
  AppIcon,
  AppMenuGroup,
  AppMenuRow,
  AppScreen,
  AppSection,
} from '../../components/ui';
import { useAppStatus } from '../../hooks/useAppStatus';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useTheme } from '../../theme/ThemeProvider';
import { Choices } from '../payments/kit';
import { accountMenu, type MenuItem } from './account-menu';
import { SCREEN_TITLES } from './screen-titles';

const EMAIL = 'pranora9@gmail.com';

/** Every page of the person in one place, with the settings, help and sign out. */
export function AccountTab() {
  const { t, locale, toggleLocale } = useLocale();
  const { mode, colors, spacing, typography, toggleTheme } = useTheme();
  const router = useRouter();
  const { user, profile, roles, signOut } = useSession();
  const { access } = useDashboardAccess();
  const { unread, isOpen } = useAppStatus();
  const [isWorker] = useLiveData<boolean>(
    async (client) => (await getMyServiceJobs(client)).isWorker,
    {
      empty: false,
      sample: false,
    }
  );
  const text = (key: string) => t(`dash-core:menu.${key}`);
  const go = (route: string) => () => router.navigate(route as never);
  const titleOf = ({ route, label }: MenuItem) => {
    const name = route.slice(1);
    return label
      ? t(label)
      : ((SCREEN_TITLES[name] ?? SCREEN_TITLES[`${name}/index`])?.[locale] ?? name);
  };

  const groups = accountMenu({
    allowed: access.allowed,
    isVet: roles.some((role) => role.role === 'vet' && role.status === 'verified'),
    isWorker,
  });
  const name = profile?.full_name || t('dash-consumer:links.account');
  const contact = profile?.phone || user?.phone || user?.email;

  return (
    <AppScreen>
      <AppCard onPress={go('/account')} accessibilityLabel={`${name}. ${text('edit')}`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          {profile?.avatar_url ? (
            <Image
              source={{ uri: profile.avatar_url }}
              style={{ width: 60, height: 60, borderRadius: 30 }}
            />
          ) : (
            <View
              style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.accentSoft,
              }}
            >
              <AppIcon name="user" size={30} color={colors.accent} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[typography.h3, { color: colors.text }]}>{name}</Text>
            {contact ? (
              <Text style={[typography.caption, { color: colors.textMuted }]}>{contact}</Text>
            ) : null}
            <Text style={[typography.caption, { color: colors.accent, fontWeight: '600' }]}>
              {text('edit')}
            </Text>
          </View>
          <AppIcon name="chevron-right" size={18} color={colors.textMuted} />
        </View>
      </AppCard>

      {groups.map(({ title, tone, items }) => {
        const open = items.filter((item) => isOpen(item.route));
        if (!open.length) return null;
        return (
          <AppSection key={title} title={t(title)}>
            <AppMenuGroup>
              {open.map((item) => (
                <AppMenuRow
                  key={item.route}
                  title={titleOf(item)}
                  icon={item.icon}
                  tone={tone}
                  onPress={go(item.route)}
                />
              ))}
            </AppMenuGroup>
          </AppSection>
        );
      })}

      <AppSection title={text('settings')}>
        <AppMenuGroup>
          <AppMenuRow
            title={t('dash-consumer:links.notifications')}
            icon="bell"
            badge={unread ? formatNumber(unread, locale) : undefined}
            onPress={go('/notifications')}
          />
          <AppMenuRow
            title={text('language')}
            icon="globe"
            trailing={
              <Choices
                options={[
                  { id: 'bn', label: 'বাংলা' },
                  { id: 'en', label: 'English' },
                ]}
                value={locale}
                onChange={(id) => id !== locale && void toggleLocale()}
              />
            }
          />
          <AppMenuRow
            title={text('theme')}
            icon={mode === 'dark' ? 'moon' : 'sun'}
            trailing={
              <Choices
                options={[
                  { id: 'light', label: text('light') },
                  { id: 'dark', label: text('dark') },
                ]}
                value={mode}
                onChange={(id) => id !== mode && toggleTheme()}
              />
            }
          />
          {isOpen('/offline-ai') && (
            <AppMenuRow
              title={SCREEN_TITLES['offline-ai']![locale]}
              icon="download"
              onPress={go('/offline-ai')}
            />
          )}
        </AppMenuGroup>
      </AppSection>

      <AppSection title={text('help')}>
        <AppMenuGroup>
          <AppMenuRow
            title={SCREEN_TITLES.emergency![locale]}
            icon="emergency"
            tone="red"
            onPress={go('/emergency')}
          />
          <AppMenuRow
            title={text('contact')}
            icon="mail"
            onPress={() => void Linking.openURL(`mailto:${EMAIL}`).catch(() => undefined)}
          />
          <AppMenuRow title={SCREEN_TITLES.terms![locale]} icon="file" onPress={go('/terms')} />
          <AppMenuRow title={SCREEN_TITLES.privacy![locale]} icon="lock" onPress={go('/privacy')} />
        </AppMenuGroup>
      </AppSection>

      <AppButton
        title={t('auth:logout')}
        variant="outline"
        fullWidth
        leftIcon={<AppIcon name="logout" size={18} color={colors.text} />}
        onPress={() => {
          router.navigate('/');
          void signOut();
        }}
      />
    </AppScreen>
  );
}
