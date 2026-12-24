import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Same values as the CSS variables in apps/web/app/globals.css. */
const dark = {
  bg: '#10140F',
  card: '#1A1F18',
  elevated: '#222820',
  tinted: 'rgba(111,175,122,0.14)',
  glass: 'rgba(16,20,15,0.94)',
  text: '#FFFFFF',
  textSecondary: '#A3A89F',
  textDisabled: '#5C6159',
  borderSubtle: 'rgba(255,255,255,0.07)',
  borderMedium: 'rgba(255,255,255,0.14)',
  accent: '#6FAF7A',
  onAccent: '#10140F',
  button: '#FFFFFF',
  buttonText: '#10140F',
  danger: '#D13B32',
  dangerText: '#FF8B84',
  dangerSoft: 'rgba(209,59,50,0.15)',
  noticeText: '#FDE68A',
  noticeSoft: 'rgba(120,53,15,0.35)',
};

export type Palette = typeof dark;

const light: Palette = {
  bg: '#F6F7F2',
  card: '#FFFFFF',
  elevated: '#EDF0E8',
  tinted: '#E4EFE6',
  glass: 'rgba(246,247,242,0.96)',
  text: '#141812',
  textSecondary: '#5F665B',
  textDisabled: '#8B9286',
  borderSubtle: 'rgba(20,24,18,0.08)',
  borderMedium: 'rgba(20,24,18,0.16)',
  accent: '#2F6B45',
  onAccent: '#FFFFFF',
  button: '#2F6B45',
  buttonText: '#FFFFFF',
  danger: '#D13B32',
  dangerText: '#B52F27',
  dangerSoft: 'rgba(209,59,50,0.12)',
  noticeText: '#78350F',
  noticeSoft: '#FFFBEB',
};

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
