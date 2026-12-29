import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { darkColors, lightColors, type ThemeColors } from '../../theme/tokens';

/** The colours of theme/tokens.ts under the names the older screens use, so both sets always match. */
const palette = (c: ThemeColors) => ({
  bg: c.bg,
  card: c.card,
  elevated: c.elevated,
  tinted: c.accentSoft,
  glass: c.glass,
  text: c.text,
  textSecondary: c.textMuted,
  textDisabled: c.textDisabled,
  borderSubtle: c.border,
  borderMedium: c.borderStrong,
  accent: c.accent,
  onAccent: c.accentText,
  button: c.accent,
  buttonText: c.accentText,
  danger: c.emergency,
  dangerText: c.dangerText,
  dangerSoft: c.emergencySoft,
  noticeText: c.noticeText,
  noticeSoft: c.noticeSoft,
});

export type Palette = ReturnType<typeof palette>;

const dark = palette(darkColors);
const light = palette(lightColors);

type ThemeName = 'dark' | 'light';
const STORAGE_KEY = 'pranora-theme';

const ThemeContext = createContext<{ theme: ThemeName; colors: Palette; toggleTheme: () => void } | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeName>('dark');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => saved === 'light' && setTheme('light'))
      .catch(() => undefined);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      colors: theme === 'dark' ? dark : light,
      toggleTheme: () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
      },
    }),
    [theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
