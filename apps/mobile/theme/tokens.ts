export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  card: 16,
  sheet: 24,
  pill: 999,
} as const;

export const typography = {
  hero: { fontSize: 28, fontWeight: '700' as const, lineHeight: 36 },
  h1: { fontSize: 24, fontWeight: '700' as const, lineHeight: 32 },
  h2: { fontSize: 20, fontWeight: '700' as const, lineHeight: 28 },
  h3: { fontSize: 16, fontWeight: '600' as const, lineHeight: 22 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 21 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
  label: { fontSize: 11, fontWeight: '700' as const, lineHeight: 15 },
} as const;

export interface ThemeColors {
  bg: string;
  card: string;
  elevated: string;
  text: string;
  textMuted: string;
  textDisabled: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  emergency: string;
  emergencySoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  tabBar: string;
  headerBg: string;
  headerText: string;
  overlay: string;
}

export const lightColors: ThemeColors = {
  bg: '#F6F7F2',
  card: '#FFFFFF',
  elevated: '#EDF0E8',
  text: '#141812',
  textMuted: '#5F665B',
  textDisabled: '#8B9286',
  border: 'rgba(20, 24, 18, 0.08)',
  borderStrong: 'rgba(20, 24, 18, 0.16)',
  accent: '#2F6B45',
  accentText: '#FFFFFF',
  accentSoft: '#E4EFE6',
  emergency: '#D13B32',
  emergencySoft: 'rgba(209, 59, 50, 0.10)',
  warning: '#B45309',
  warningSoft: 'rgba(232, 166, 43, 0.16)',
  info: '#0369A1',
  infoSoft: '#E0F2FE',
  tabBar: '#FFFFFF',
  headerBg: '#2F6B45',
  headerText: '#FFFFFF',
  overlay: 'rgba(16, 20, 15, 0.45)',
};

export const darkColors: ThemeColors = {
  bg: '#10140F',
  card: '#1A1F18',
  elevated: '#222820',
  text: '#FFFFFF',
  textMuted: '#A3A89F',
  textDisabled: '#5C6159',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  accent: '#6FAF7A',
  accentText: '#10140F',
  accentSoft: 'rgba(111, 175, 122, 0.16)',
  emergency: '#D13B32',
  emergencySoft: 'rgba(209, 59, 50, 0.18)',
  warning: '#E8A62B',
  warningSoft: 'rgba(232, 166, 43, 0.16)',
  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.15)',
  tabBar: '#141913',
  headerBg: '#141913',
  headerText: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.65)',
};
