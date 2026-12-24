import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useLocale } from '@pranora/i18n';

export interface HeadlineLine {
  bn: string;
  en: string;
  style: TextStyle & { fontSize: number; lineHeight: number };
}

const WORD_DELAY = 110;
const useNativeDriver = Platform.OS !== 'web';

interface WordProps {
  text: string;
  order: number;
  style: StyleProp<TextStyle>;
  still: boolean;
}

/** Rises in once, then joins a soft wave every few seconds. Matches .hero-word on the web. */
function Word({ text, order, style, still }: WordProps) {
  const enter = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (still) {
      enter.setValue(1);
      wave.setValue(0);
      return;
    }
    const lift = (toValue: number) =>
      Animated.timing(wave, {
        toValue,
        duration: 350,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver,
      });
    const animation = Animated.sequence([
      Animated.delay(order * WORD_DELAY),
      Animated.timing(enter, {
        toValue: 1,
        duration: 700,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver,
      }),
      Animated.delay(1700),
      Animated.loop(Animated.sequence([lift(1), lift(0), Animated.delay(4300)])),
    ]);
    animation.start();
    return () => animation.stop();
  }, [enter, wave, order, still]);

  const translateY = Animated.add(
    enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }),
    wave.interpolate({ inputRange: [0, 1], outputRange: [0, -3] })
  );

  return (
    <Animated.View style={{ opacity: enter, transform: [{ translateY }] }}>
      <Text style={style}>{text}</Text>
    </Animated.View>
  );
}

/** Splits on spaces, never inside a word: Bangla letters must stay joined to shape correctly. */
function wordsOf(line: string) {
  return line.split(' ');
}

export function AnimatedHeadline({ lines }: { lines: HeadlineLine[] }) {
  const { locale } = useLocale();
  const other = locale === 'bn' ? 'en' : 'bn';
  const [still, setStill] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => subscription.remove();
  }, []);

  // Keep each line on one row on very small phones
  const scale = useWindowDimensions().width < 360 ? 0.85 : 1;
  const sized = ({ style }: HeadlineLine): TextStyle => ({
    ...style,
    fontSize: style.fontSize * scale,
    lineHeight: style.lineHeight * scale,
  });

  let order = 0;

  return (
    <View accessible accessibilityRole="header" accessibilityLabel={lines.map((l) => l[locale]).join(', ')}>
      {lines.map((line) => (
        <View key={line.en} style={styles.line}>
          {/* The key restarts the entrance when the language changes */}
          <View key={locale} style={styles.words}>
            {wordsOf(line[locale]).map((word, i) => (
              <Word key={`${word}-${i}`} text={word} order={order++} style={sized(line)} still={still} />
            ))}
          </View>
          {/* Invisible copy keeps the space identical in both languages */}
          <View style={[styles.words, styles.overlap]} aria-hidden>
            {wordsOf(line[other]).map((word, i) => (
              <Text key={`${word}-${i}`} style={sized(line)}>
                {word}
              </Text>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
  },
  words: {
    width: '100%',
    flexShrink: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 6,
  },
  overlap: {
    marginLeft: '-100%',
    opacity: 0,
  },
});
