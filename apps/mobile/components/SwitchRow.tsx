import React from 'react';
import { Switch, View } from 'react-native';
import { useTheme } from '../features/theme/theme';
import { Txt } from '../features/payments/kit';

/** A yes-or-no setting with its label. */
export function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <Txt bold>{label}</Txt>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.button }}
      />
    </View>
  );
}
