import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useLocale } from '@pranora/i18n';

interface BiTextProps {
  bn: string;
  en: string;
  /** Needs an explicit lineHeight: Bangla and Latin fonts have different natural heights. */
  style?: StyleProp<TextStyle>;
  /** Fill the row and wrap (paragraphs, full-width buttons). Default: a single-line label sized to its text. */
  block?: boolean;
  numberOfLines?: number;
}

/**
 * Shows the active language while an invisible copy of the other one holds its space.
 * The box is always sized for the longer text, so switching language never moves the layout.
 */
export function BiText({ bn, en, style, block = false, numberOfLines }: BiTextProps) {
  const { isBangla } = useLocale();
  const shown = isBangla ? bn : en;
  const other = isBangla ? en : bn;

  return (
    <View style={block ? styles.block : styles.inline}>
      <Text style={[style, block && styles.fill]} numberOfLines={block ? numberOfLines : 1}>
        {shown}
      </Text>
      <View
        style={block ? [styles.fill, styles.overlap] : styles.widthOnly}
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text style={style} numberOfLines={block ? numberOfLines : 1}>
          {other}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: {
    flexShrink: 1,
  },
  block: {
    flexDirection: 'row',
    alignSelf: 'stretch',
  },
  fill: {
    width: '100%',
    flexShrink: 0,
  },
  // Sits on top of the visible text, so the row is as tall as the taller of the two
  overlap: {
    marginLeft: '-100%',
    opacity: 0,
  },
  widthOnly: {
    height: 0,
    opacity: 0,
    overflow: 'hidden',
  },
});
