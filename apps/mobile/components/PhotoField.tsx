import React, { useState, type Dispatch, type SetStateAction } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Camera, Images, X } from '../lib/icons';
import { MAX_PHOTOS, pickPhotos, type PhotoSource } from '../lib/photos';
import { useTheme } from '../theme/ThemeProvider';
import { AppButton } from './ui';

interface PhotoFieldProps {
  photos: string[];
  setPhotos: Dispatch<SetStateAction<string[]>>;
  /** True while photos are being prepared. The form must not be sent then. */
  onBusy: (busy: boolean) => void;
  disabled?: boolean;
  max?: number;
  /** Shown above the buttons in place of the usual text. */
  hint?: string;
}

/** Buttons for the camera and the gallery, and the photos chosen so far. */
export function PhotoField({ photos, setPhotos, onBusy, disabled = false, max = MAX_PHOTOS, hint }: PhotoFieldProps) {
  const { t, locale } = useLocale();
  const { colors, radius, spacing } = useTheme();
  const [busy, setBusy] = useState<PhotoSource | null>(null);
  const [problem, setProblem] = useState<'denied' | 'failed' | null>(null);

  const room = max - photos.length;
  const isLocked = disabled || busy !== null;

  const add = async (source: PhotoSource) => {
    setProblem(null);
    setBusy(source);
    onBusy(true);
    const result = await pickPhotos(source, room);
    setPhotos((current) => [...current, ...result.photos].slice(0, max));
    setProblem(result.problem ?? null);
    setBusy(null);
    onBusy(false);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ color: colors.textMuted, fontSize: 14, lineHeight: 20 }}>
        {hint ?? t('common:photo.hint', { max: formatNumber(max, locale) })}
      </Text>

      {photos.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {photos.map((uri, index) => (
            <View key={uri} style={{ width: 96, height: 96 }}>
              <Image
                source={{ uri }}
                accessibilityLabel={t('common:photo.one', { number: formatNumber(index + 1, locale) })}
                style={{ width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.elevated }}
              />
              <Pressable
                onPress={() => setPhotos((current) => current.filter((photo) => photo !== uri))}
                disabled={isLocked}
                accessibilityRole="button"
                accessibilityLabel={t('common:photo.remove', { number: formatNumber(index + 1, locale) })}
                style={{ position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'flex-end' }}
              >
                <View style={{ margin: 4, padding: 4, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.65)' }}>
                  <X size={18} color="#FFFFFF" />
                </View>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {room > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <AppButton
            title={t('common:photo.take')}
            variant="outline"
            loading={busy === 'camera'}
            disabled={isLocked}
            leftIcon={<Camera size={20} color={colors.text} />}
            onPress={() => void add('camera')}
          />
          <AppButton
            title={t('common:photo.choose')}
            variant="outline"
            loading={busy === 'library'}
            disabled={isLocked}
            leftIcon={<Images size={20} color={colors.text} />}
            onPress={() => void add('library')}
          />
        </View>
      )}

      {problem && (
        <Text accessibilityRole="alert" style={{ color: colors.emergency, fontSize: 14, lineHeight: 20 }}>
          {t(`common:photo.${problem}`)}
        </Text>
      )}
    </View>
  );
}
