import React from 'react';
import { Alert, Linking, TouchableOpacity, View } from 'react-native';
import { formatNumber, useLocale } from '@pranora/i18n';
import { useOfflineAi } from '../../hooks/useOfflineAi';
import {
  GEMMA_TERMS_URL,
  OFFLINE_MODELS,
  canRunOfflineAi,
  deleteOfflineModel,
  downloadOfflineModel,
  hasMemoryFor,
  pauseOfflineDownload,
  selectOfflineModel,
  type OfflineModel,
} from '../../lib/offlineAi';
import { Btn, Card, Notice, Page, StatusTag, Txt } from '../payments/kit';
import { useTheme } from '../theme/theme';
import { OfflineAiLink } from './OfflineAiLink';

/** Choose, download and remove the AI model that answers without internet. */
export function OfflineAiScreen() {
  const { t, locale } = useLocale();
  const { colors } = useTheme();
  const { models, activeModel } = useOfflineAi();
  const text = (key: string, params?: Record<string, string>) => t(`ai:offline.${key}`, params);
  const gb = (bytes: number) => formatNumber(Math.round(bytes / 1e8) / 10, locale);
  const isBusy = Object.values(models).some((m) => m.status === 'downloading');

  const askDelete = (model: OfflineModel) =>
    Alert.alert(text(model.id), text('askDelete'), [
      { text: t('dash-core:requests.cancel'), style: 'cancel' },
      {
        text: text('delete'),
        style: 'destructive',
        onPress: () => void deleteOfflineModel(model.id).catch(() => Alert.alert(text('errors.failed'))),
      },
    ]);

  const renderModel = (model: OfflineModel) => {
    const { status, written, error } = models[model.id];
    const percent = Math.floor((written / model.bytes) * 100);
    const hasMemory = hasMemoryFor(model);
    return (
      <Card key={model.id}>
        <Txt size={16} bold>
          {text(model.id)}
        </Txt>
        {activeModel === model.id && <StatusTag status="completed" label={text('inUse')} />}
        <Txt tone="textSecondary">{text(`${model.id}Text`)}</Txt>
        <Txt size={13}>{text('size', { size: gb(model.bytes) })}</Txt>
        <Txt size={13}>{text('ram', { ram: formatNumber(model.ramGb, locale) })}</Txt>

        {(status === 'downloading' || status === 'paused') && (
          <View style={{ gap: 6 }}>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: percent }}
              style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.elevated }}
            >
              <View style={{ width: `${percent}%`, height: 8, backgroundColor: colors.accent }} />
            </View>
            <Txt size={13}>
              {text('progress', { done: gb(written), total: gb(model.bytes), percent: formatNumber(percent, locale) })}
            </Txt>
          </View>
        )}
        {error && (
          <Txt size={13} tone="dangerText">
            {text(`errors.${error}`, { size: gb(model.bytes - written + 5e8) })}
          </Txt>
        )}

        {canRunOfflineAi && status !== 'ready' && !hasMemory && (
          <Txt size={13} tone="dangerText">
            {text('tooLittleMemory')}
          </Txt>
        )}
        {status === 'downloading' ? (
          <Btn kind="secondary" label={text('pause')} onPress={() => pauseOfflineDownload(model.id)} />
        ) : status === 'ready' ? (
          <>
            {activeModel !== model.id && (
              <Btn label={text('use')} onPress={() => void selectOfflineModel(model.id)} />
            )}
            <Btn kind="secondary" label={text('delete')} onPress={() => askDelete(model)} />
          </>
        ) : (
          <>
            <Btn
              label={text(status === 'paused' ? 'resume' : 'download')}
              disabled={!canRunOfflineAi || !hasMemory || isBusy}
              onPress={() => void downloadOfflineModel(model.id)}
            />
            {status === 'paused' && (
              <Btn kind="secondary" label={text('cancel')} onPress={() => void deleteOfflineModel(model.id)} />
            )}
          </>
        )}
      </Card>
    );
  };

  return (
    <Page title={text('title')} subtitle={text('text')}>
      <Notice text={canRunOfflineAi ? text('wifi') : text('unsupported')} />
      <OfflineAiLink />
      {OFFLINE_MODELS.map(renderModel)}
      <Txt size={13} tone="textSecondary">
        {text('notice')}
      </Txt>
      <TouchableOpacity
        onPress={() => void Linking.openURL(GEMMA_TERMS_URL)}
        accessibilityRole="link"
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Txt size={13} tone="accent">
          {text('terms')}
        </Txt>
      </TouchableOpacity>
    </Page>
  );
}
