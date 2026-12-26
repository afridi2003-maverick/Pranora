'use client';

import React, { useEffect, useState } from 'react';
import {
  DEFAULT_PUSH_SETTINGS,
  getPushSettings,
  savePushSettings,
  type PushSettings,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Switch } from '@pranora/ui';
import { useToast } from '../../components/ToastProvider';
import { useInstallApp } from '../../hooks/useInstallApp';
import { useSession } from '../../hooks/useSession';
import { isPushConfigured, readPushState, turnPushOff, turnPushOn, type PushState } from '../../lib/push';

const KINDS = ['reminders', 'nearby', 'announcements'] as const;

/** Turns push notifications on for this browser. In demo mode it only changes the screen. */
export function PushSettingsCard() {
  const { t } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { device, isInstalled } = useInstallApp();
  const { showToast } = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [settings, setSettings] = useState<PushSettings>(DEFAULT_PUSH_SETTINGS);
  const [isBusy, setIsBusy] = useState(false);

  const userId = user?.id;
  const isShown = !isLive || (isPushConfigured && Boolean(userId));

  useEffect(() => {
    if (!isShown) return;
    if (!isLive) {
      setState('off');
      return;
    }
    let active = true;
    Promise.all([readPushState(supabase), getPushSettings(supabase, userId!)])
      .then(([nextState, nextSettings]) => {
        if (!active) return;
        setState(nextState);
        setSettings(nextSettings);
      })
      // The inbox below still works, so the card just stays away
      .catch(() => active && setState(null));
    return () => {
      active = false;
    };
  }, [supabase, userId, isLive, isShown]);

  if (!isShown || !state) return null;

  const fail = () => showToast({ type: 'emergency', message: t('common:load.actionFailed') });

  const togglePush = async (on: boolean) => {
    if (isBusy) return;
    if (!isLive) {
      setState(on ? 'on' : 'off');
      return;
    }
    setIsBusy(true);
    try {
      if (on) {
        setState(await turnPushOn(supabase));
      } else {
        await turnPushOff(supabase);
        setState('off');
      }
    } catch {
      fail();
    } finally {
      setIsBusy(false);
    }
  };

  const toggleKind = async (kind: keyof PushSettings, on: boolean) => {
    if (isBusy) return;
    const before = settings;
    const next = { ...settings, [kind]: on };
    setSettings(next);
    if (!isLive) return;
    setIsBusy(true);
    try {
      await savePushSettings(supabase, userId!, next);
    } catch {
      setSettings(before);
      fail();
    } finally {
      setIsBusy(false);
    }
  };

  const canSwitch = state === 'on' || state === 'off';
  // An iPhone offers push only to a site opened from its home screen
  const help =
    state === 'unsupported' && device === 'ios' && !isInstalled ? 'installFirst' : canSwitch ? 'text' : state;

  return (
    <section
      aria-labelledby="push-title"
      className="rounded-2xl border border-stroke-subtle bg-app-card p-5"
    >
      <h2 id="push-title" className="text-lg font-semibold text-content-primary">
        {t('notifications:push.title')}
      </h2>
      <p className="mt-1 text-base text-content-secondary">{t(`notifications:push.${help}`)}</p>

      {canSwitch && (
        <Switch
          checked={state === 'on'}
          onChange={togglePush}
          disabled={isBusy}
          className="mt-2"
          label={<span className="text-base">{t('notifications:push.thisDevice')}</span>}
        />
      )}

      {state === 'on' && (
        <div className="mt-3 border-t border-stroke-subtle pt-3">
          <p className="text-base text-content-secondary">{t('notifications:push.always')}</p>
          <ul className="mt-1">
            {KINDS.map((kind) => (
              <li key={kind}>
                <Switch
                  checked={settings[kind]}
                  onChange={(on) => toggleKind(kind, on)}
                  disabled={isBusy}
                  label={<span className="text-base">{t(`notifications:push.${kind}`)}</span>}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
