import React from 'react';
import { StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { ArrowUpRight, type LucideIcon } from '../../lib/icons';
import { BiText } from './BiText';

interface PillProps {
  bn: string;
  en: string;
  onPress: () => void;
  color: string;
  style: StyleProp<ViewStyle>;
  arrow?: boolean;
  icon?: LucideIcon;
  iconColor?: string;
  small?: boolean;
}

export function Pill({ bn, en, onPress, color, style, arrow, icon: Icon, iconColor = color, small }: PillProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="link"
      activeOpacity={0.85}
      style={[styles.pill, small && styles.small, style]}
    >
      {Icon && <Icon size={16} color={iconColor} />}
      <BiText style={[styles.text, small && styles.smallText, { color }]} bn={bn} en={en} />
      {arrow && <ArrowUpRight size={small ? 14 : 16} color={color} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  small: { gap: 6, paddingHorizontal: 16, paddingVertical: 8 },
  text: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
  smallText: { fontSize: 12, lineHeight: 18 },
});
