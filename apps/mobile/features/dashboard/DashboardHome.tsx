import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { canOpenDashboard, pickDashboard, readSigninRole, type DashboardKey } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import RescuerAssignmentsScreen from '../../app/rescue/assignments';
import { OfflineAiLink } from '../ai/OfflineAiLink';
import { Btn, Card, Choices, Loading, Page, Txt } from '../payments/kit';
import { ProviderDashboardScreen } from '../provider';
import { ShelterDashboardScreen } from '../shelter';
import { AdminHome } from './AdminHome';
import { OwnerHome } from './OwnerHome';
import { ShopHome } from './ShopHome';

const SCREENS: Record<DashboardKey, React.ComponentType> = {
  superadmin: AdminHome,
  admin: AdminHome,
  doctor: ProviderDashboardScreen,
  provider: ProviderDashboardScreen,
  vendor: ShopHome,
  shelter: ShelterDashboardScreen,
  rescuer: RescuerAssignmentsScreen,
  consumer: OwnerHome,
};

/**
 * The dashboard of the person's role, with a switch when they hold more than one.
 * This only decides what is shown; the database rules protect the data.
 */
export function DashboardHome() {
  const { t } = useLocale();
  const router = useRouter();
  /** The role chosen at sign in. */
  const asked = readSigninRole(useLocalSearchParams<{ as?: string }>().as);
  const { user, reloadRoles } = useSession();
  const { status, access } = useDashboardAccess();
  const [choice, setChoice] = useState<string | null>(null);
  const [choiceRead, setChoiceRead] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const storageKey = `pranora-dashboard:${user?.id}`;

  useEffect(() => {
    let current = true;
    setChoiceRead(false);
    AsyncStorage.getItem(storageKey)
      .catch(() => null)
      .then((saved) => {
        if (!current) return;
        setChoice(saved);
        setChoiceRead(true);
      });
    return () => {
      current = false;
    };
  }, [storageKey]);

  const askedOpens = asked !== null && canOpenDashboard(access, asked);
  useEffect(() => {
    if (status !== 'ready' || !choiceRead || !asked || !askedOpens) return;
    setChoice(asked);
    void AsyncStorage.setItem(storageKey, asked).catch(() => undefined);
    // Used once, so the switch below keeps working
    router.setParams({ as: '' });
  }, [status, choiceRead, asked, askedOpens, storageKey, router]);

  if (status === 'error') {
    return (
      <Page>
        <Card>
          <Txt size={16} bold>
            {t('dash-core:gate.errorTitle')}
          </Txt>
          <Txt tone="textSecondary">{t('dash-core:gate.errorText')}</Txt>
          <Btn
            label={t('common:load.retry')}
            disabled={retrying}
            onPress={() => {
              setRetrying(true);
              void reloadRoles().finally(() => setRetrying(false));
            }}
          />
        </Card>
        <OfflineAiLink />
      </Page>
    );
  }
  if (status === 'loading' || !choiceRead) return <Loading />;

  const open = pickDashboard(access, askedOpens ? asked : choice);
  const refused = asked && !askedOpens && !access.pending.includes(asked) ? asked : null;
  const refusedState = refused && access.rejected.includes(refused) ? 'rejected' : 'noRole';
  const Screen = SCREENS[open];
  const select = (key: DashboardKey) => {
    setChoice(key);
    void AsyncStorage.setItem(storageKey, key).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1 }}>
      {(access.allowed.length > 1 || access.pending.length > 0 || refused) && (
        <View style={{ padding: 12, gap: 8 }}>
          {access.allowed.length > 1 && (
            <Choices
              options={access.allowed.map((key) => ({ id: key, label: t(`dash-core:roles.${key}`) }))}
              value={open}
              onChange={select}
            />
          )}
          {refused && (
            <Card>
              <Txt bold>{t(`dash-core:gate.${refusedState}Title`)}</Txt>
              <Txt size={13} tone="textSecondary">
                {t(`dash-core:gate.${refusedState}Text`, { role: t(`dash-core:roles.${refused}`) })}
              </Txt>
              <Btn
                kind="secondary"
                label={t('dash-core:gate.requestRole')}
                onPress={() => router.push('/onboarding/roles' as never)}
              />
            </Card>
          )}
          {access.pending.map((key) => (
            <Card key={key}>
              <Txt bold>{t('dash-core:gate.pendingTitle')}</Txt>
              <Txt size={13} tone="textSecondary">
                {t('dash-core:gate.pendingText', { role: t(`dash-core:roles.${key}`) })}
              </Txt>
              <Btn
                kind="secondary"
                label={t('auth:welcome.seeRequest')}
                onPress={() => router.push('/onboarding/roles' as never)}
              />
            </Card>
          ))}
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Screen />
      </View>
    </View>
  );
}
