import React, { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Switch, View } from 'react-native';
import {
  DEFAULT_PUSH_SETTINGS,
  getPushSettings,
  savePushSettings,
  type PushSettings,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { useSession } from '../../hooks/useSession';
import { isPushConfigured, readPushState, turnPushOff, turnPushOn, type PushState } from '../../lib/push';
import { Btn, Card, Txt } from '../payments/kit';
import { useTheme } from '../theme/theme';

const KINDS = ['reminders', 'nearby', 'announcements'] as const;

/** Turns push notifications on for this phone. Hidden until the app has its Expo project ID. */
export function PushSettingsCard() {
  const { t } = useLocale();
  const { supabase, user } = useSession();
  const [state, setState] = useState<PushState | null>(null);
  const [settings, setSettings] = useState<PushSettings>(DEFAULT_PUSH_SETTINGS);
  const [busy, setBusy] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!isPushConfigured || !supabase || !userId) return undefined;
    let active = true;
    const load = () =>
      Promise.all([readPushState(supabase), getPushSettings(supabase, userId)])
        .then(([nextState, nextSettings]) => {
          if (!active) return;
          setState(nextState);
          setSettings(nextSettings);
        })
        // The inbox below still works, so the card just stays as it is
        .catch(() => undefined);
    void load();
    // Again after a visit to the phone's settings
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void load();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [supabase, userId]);

  if (!supabase || !userId || !state) return null;

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      Alert.alert(t('common:load.actionFailed'));
    } finally {
      setBusy(false);
    }
  };

  const togglePush = (on: boolean) =>
    attempt(async () => {
      if (on) {
        setState(await turnPushOn(supabase));
      } else {
        await turnPushOff(supabase);
        setState('off');
      }
    });

  const toggleKind = (kind: keyof PushSettings, on: boolean) =>
    attempt(async () => {
      const next = { ...settings, [kind]: on };
      setSettings(next);
      try {
        await savePushSettings(supabase, userId, next);
      } catch (error) {
        setSettings(settings);
        throw error;
      }
    });

  return (
    <Card>
      <Txt size={16} bold>{t('notifications:push.title')}</Txt>
      <Txt size={13} tone="textSecondary">
        {t(`notifications:push.${state === 'blocked' ? 'phoneBlocked' : 'text'}`)}
      </Txt>
      {state === 'blocked' ? (
        <Btn
          kind="secondary"
          label={t('notifications:push.openSettings')}
          onPress={() => void Linking.openSettings()}
        />
      ) : (
        <SwitchRow
          label={t('notifications:push.thisDevice')}
          value={state === 'on'}
          disabled={busy}
          onChange={(on) => void togglePush(on)}
        />
      )}
      {state === 'on' && (
        <>
          <Txt size={13} tone="textSecondary">{t('notifications:push.always')}</Txt>
          {KINDS.map((kind) => (
            <SwitchRow
              key={kind}
              label={t(`notifications:push.${kind}`)}
              value={settings[kind]}
              disabled={busy}
              onChange={(on) => void toggleKind(kind, on)}
            />
          ))}
        </>
      )}
    </Card>
  );
}

function SwitchRow({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <Txt>{label}</Txt>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.borderMedium }}
      />
    </View>
  );
}
