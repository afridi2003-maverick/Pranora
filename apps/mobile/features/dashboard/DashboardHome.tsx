import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { pickDashboard, type DashboardKey } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { PickField } from '../../components/PickField';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import { OfflineAiLink } from '../ai/OfflineAiLink';
import { Btn, Card, Loading, Page, Txt } from '../payments/kit';
import { DoctorVisitsScreen, ProviderDashboardScreen } from '../provider';
import { RescuerHome } from '../rescue';
import { ShelterDashboardScreen } from '../shelter';
import { AdminHome } from './AdminHome';
import { OwnerHome } from './OwnerHome';
import { ShopHome } from './ShopHome';
import { SuperAdminHome } from './SuperAdminHome';

const SCREENS: Record<DashboardKey, React.ComponentType> = {
  superadmin: SuperAdminHome,
  admin: AdminHome,
  doctor: DoctorVisitsScreen,
  provider: ProviderDashboardScreen,
  vendor: ShopHome,
  shelter: ShelterDashboardScreen,
  rescuer: RescuerHome,
  consumer: OwnerHome,
};

/**
 * The dashboard of the person's role, with a switch when they hold more than one.
 * This only decides what is shown; the database rules protect the data.
 */
export function DashboardHome() {
  const { t } = useLocale();
  const router = useRouter();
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

  const retry = () => {
    setRetrying(true);
    void reloadRoles().finally(() => setRetrying(false));
  };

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
            onPress={retry}
          />
        </Card>
        <OfflineAiLink />
      </Page>
    );
  }
  if (status === 'loading' || !choiceRead) return <Loading />;

  const toRoles = () => router.push('/onboarding/roles' as never);
  const waiting = access.pending.map((key) => (
    <Card key={key}>
      <Txt bold>{t('dash-core:gate.pendingTitle')}</Txt>
      <Txt size={13} tone="textSecondary">
        {t('dash-core:gate.pendingText', { role: t(`dash-core:roles.${key}`) })}
      </Txt>
      <Btn kind="secondary" label={t('auth:welcome.seeRequest')} onPress={toRoles} />
    </Card>
  ));

  // A new account that chose to work here has no dashboard until an admin approves it
  if (access.allowed.length === 0) {
    return (
      <Page title={t('dash-core:requests.title')} subtitle={t('dash-core:requests.chosenText')}>
        {waiting}
        {waiting.length === 0 && <Btn label={t('dash-core:gate.myRoles')} onPress={toRoles} />}
        <Btn
          kind="secondary"
          label={t('dash-core:gate.checkAgain')}
          disabled={retrying}
          onPress={retry}
        />
        <OfflineAiLink />
      </Page>
    );
  }

  const open = pickDashboard(access, choice);
  const Screen = SCREENS[open];
  const select = (key: DashboardKey) => {
    setChoice(key);
    void AsyncStorage.setItem(storageKey, key).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1 }}>
      {(access.allowed.length > 1 || access.pending.length > 0) && (
        <View style={{ padding: 12, gap: 8 }}>
          {access.allowed.length > 1 && (
            <PickField
              label={t('dash-core:switcher.label')}
              value={open}
              options={access.allowed.map((key) => ({
                id: key,
                label: t(`dash-core:roles.${key}`),
              }))}
              onChange={select}
            />
          )}
          {waiting}
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Screen />
      </View>
    </View>
  );
}
