import React, { useEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocale } from '@pranora/i18n';
import { PawPrint } from '../../lib/icons';

// The same in both themes. PAPER is also the splash colour in app.json, so the two run together.
const PAPER = '#F6F7F2';
const GREEN = '#2F6B45';
const LOGO = 112;
const STEPS = 6;
const STEP_MS = 130;

/** Paw prints walk in, become the logo, and its green opens the app. A tap skips it. */
export function AppIntro({ onDone }: { onDone: () => void }) {
  const { t } = useLocale();
  const { width, height } = useWindowDimensions();
  const steps = useRef(Array.from({ length: STEPS }, () => new Animated.Value(0))).current;
  const logo = useRef(new Animated.Value(0)).current;
  const name = useRef(new Animated.Value(0)).current;
  const fill = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const to = (value: Animated.Value, toValue: number, duration: number, delay = 0) =>
      Animated.timing(value, {
        toValue,
        duration,
        delay,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      });
    let stopped = false;
    let running: Animated.CompositeAnimation | undefined;

    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((still) => {
        if (stopped) return;
        if (still) {
          logo.setValue(1);
          name.setValue(1);
          running = to(exit, 0, 200, 900);
        } else {
          running = Animated.sequence([
            Animated.stagger(STEP_MS, steps.map((step) => to(step, 1, 200))),
            Animated.parallel([
              Animated.spring(logo, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
              to(name, 1, 380, 220),
            ]),
            to(fill, 1, 480, 350),
            to(exit, 0, 260),
          ]);
        }
        running.start(({ finished }) => finished && done.current());
      });

    return () => {
      stopped = true;
      running?.stop();
    };
  }, [steps, logo, name, fill, exit]);

  const centre = { x: width / 2, y: height * 0.42 };
  /** From the lower left edge up to the middle, left foot and right foot in turn. */
  const prints = useMemo(
    () =>
      steps.map((_, i) => {
        const along = i / STEPS;
        const side = i % 2 ? 15 : -15;
        return {
          left: -10 + (centre.x - 20) * along + side * 0.7,
          top: centre.y + height * 0.3 * (1 - along) ** 1.4 + side,
        };
      }),
    [steps, centre.x, centre.y, height]
  );
  // Big enough to reach the far corners from the logo
  const cover = (2.2 * Math.hypot(width / 2, height * 0.58)) / LOGO;
  const printsFade = logo.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.page, { opacity: exit }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => done.current()}
        accessibilityRole="button"
        accessibilityLabel={t('common:intro.skip')}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: printsFade }]}>
          {prints.map((place, i) => (
            <Animated.View
              key={i}
              style={[
                styles.print,
                place,
                {
                  opacity: steps[i],
                  transform: [{ scale: steps[i]!.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }],
                },
              ]}
            >
              <PawPrint size={30} color={GREEN} fill={GREEN} strokeWidth={1.5} />
            </Animated.View>
          ))}
        </Animated.View>

        <Animated.View
          style={[
            styles.words,
            {
              top: centre.y + LOGO / 2 + 24,
              opacity: Animated.multiply(
                name,
                fill.interpolate({ inputRange: [0, 0.25], outputRange: [1, 0], extrapolate: 'clamp' })
              ),
              transform: [{ translateY: name.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
            },
          ]}
        >
          <Text style={styles.name}>{t('common:appName')}</Text>
          <Text style={styles.line}>{t('common:intro.line')}</Text>
        </Animated.View>

        <Animated.View
          style={[
            styles.logo,
            { left: centre.x - LOGO / 2, top: centre.y - LOGO / 2, transform: [{ scale: logo }] },
          ]}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              styles.disc,
              { transform: [{ scale: fill.interpolate({ inputRange: [0, 1], outputRange: [1, cover] }) }] },
            ]}
          />
          <View>
            <PawPrint size={58} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.8} />
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: PAPER, overflow: 'hidden', zIndex: 10, elevation: 10 },
  print: { position: 'absolute' },
  logo: { position: 'absolute', width: LOGO, height: LOGO, alignItems: 'center', justifyContent: 'center' },
  disc: { borderRadius: LOGO / 2, backgroundColor: GREEN },
  words: { position: 'absolute', left: 24, right: 24, alignItems: 'center', gap: 6 },
  name: { color: '#141812', fontSize: 34, lineHeight: 50, fontWeight: '700', textAlign: 'center' },
  line: { color: '#5F665B', fontSize: 16, lineHeight: 25, textAlign: 'center' },
});
