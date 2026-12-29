import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { Btn, Dialog } from '../features/payments/kit';
import { useTheme } from '../theme/ThemeProvider';
import { AppIcon } from './ui';

interface PickFieldProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  onChange: (value: T) => void;
}

/** One choice from a list that is too long to show as buttons. */
export function PickField<T extends string>({
  label,
  value,
  options,
  onChange,
}: PickFieldProps<T>) {
  const { t } = useLocale();
  const { colors, radius, typography } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const chosen = options.find(({ id }) => id === value)?.label ?? '';

  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>{label}</Text>
      <Pressable
        onPress={() => setIsOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosen}`}
        style={{
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.borderStrong,
          backgroundColor: colors.elevated,
        }}
      >
        <Text style={[typography.body, { flex: 1, color: colors.text }]}>{chosen}</Text>
        <AppIcon name="chevron-right" size={18} color={colors.textMuted} />
      </Pressable>
      {isOpen && (
        <Dialog title={label} onClose={() => setIsOpen(false)}>
          <View>
            {options.map((option) => {
              const selected = option.id === value;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => {
                    setIsOpen(false);
                    if (!selected) onChange(option.id);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <Text
                    style={[
                      typography.body,
                      { flex: 1, color: selected ? colors.accent : colors.text },
                      selected && { fontWeight: '700' },
                    ]}
                  >
                    {option.label}
                  </Text>
                  {selected && <AppIcon name="check" size={20} color={colors.accent} />}
                </Pressable>
              );
            })}
          </View>
          <Btn
            kind="secondary"
            label={t('common:actions.cancel')}
            onPress={() => setIsOpen(false)}
          />
        </Dialog>
      )}
    </View>
  );
}
