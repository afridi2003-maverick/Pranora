import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { useLocale } from '@pranora/i18n';
import { AppButton } from '../../components/ui';
import { getCurrentPlace, type Place } from '../../lib/location';
import { canShowMap } from '../../lib/maps';
import { useTheme } from '../../theme/ThemeProvider';

interface PlacePickerProps {
  label: string;
  value: Place | null;
  /** Where the map opens while there is no pin. */
  center: Place;
  onChange: (place: Place) => void;
  error?: string;
}

const isInBangladesh = ({ lat, lng }: Place) => lat > 20.3 && lat < 26.8 && lng > 87.9 && lng < 92.8;
const regionAt = ({ lat, lng }: Place, span: number) => ({
  latitude: lat,
  longitude: lng,
  latitudeDelta: span,
  longitudeDelta: span,
});

/** Asks for one exact place, by GPS or by tapping the map. It never fills in a place by itself. */
export function PlacePicker({ label, value, center, onChange, error }: PlacePickerProps) {
  const { t } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();
  const map = useRef<MapView | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (value) map.current?.animateToRegion(regionAt(value, 0.01), 400);
    else map.current?.animateToRegion(regionAt(center, 0.2), 400);
  }, [value, center]);

  const pick = (place: Place) => {
    if (!isInBangladesh(place)) return setProblem(t('map:pin.outside'));
    setProblem(undefined);
    onChange(place);
  };

  const useMyPlace = async () => {
    setIsLocating(true);
    const place = await getCurrentPlace();
    setIsLocating(false);
    if (place) pick(place);
    else setProblem(t(canShowMap ? 'map:pin.noGps' : 'map:pin.noGpsNoMap'));
  };

  const message = problem ?? (value ? undefined : error && (canShowMap ? error : t('map:pin.helpNoMap')));
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ ...typography.body, fontWeight: '700', color: colors.text }}>{label}</Text>
      <Text style={{ ...typography.body, color: colors.textMuted }}>{t(canShowMap ? 'map:pin.help' : 'map:pin.helpNoMap')}</Text>
      <AppButton title={t('map:useMyLocation')} variant="outline" loading={isLocating} onPress={useMyPlace} />
      {canShowMap && <View
        style={{
          height: 240,
          overflow: 'hidden',
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: message ? colors.emergency : colors.borderStrong,
        }}
      >
        <MapView
          ref={map}
          provider={PROVIDER_DEFAULT}
          style={{ flex: 1 }}
          initialRegion={regionAt(value ?? center, 0.2)}
          onPress={(event) => {
            const { latitude, longitude } = event.nativeEvent.coordinate;
            pick({ lat: latitude, lng: longitude });
          }}
        >
          {value && <Marker coordinate={{ latitude: value.lat, longitude: value.lng }} />}
        </MapView>
      </View>}
      {(!!message || value) && (
        <Text
          accessibilityRole={message ? 'alert' : undefined}
          style={{ ...typography.body, color: message ? colors.emergency : colors.accent }}
        >
          {message ?? t(canShowMap ? 'map:pin.set' : 'map:pin.setNoMap')}
        </Text>
      )}
    </View>
  );
}
