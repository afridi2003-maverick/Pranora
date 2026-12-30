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

/** Line heights leave room for the marks above and below Bangla letters. */
export const typography = {
  hero: { fontSize: 28, fontWeight: '700' as const, lineHeight: 42 },
  h1: { fontSize: 24, fontWeight: '700' as const, lineHeight: 36 },
  h2: { fontSize: 20, fontWeight: '700' as const, lineHeight: 30 },
  h3: { fontSize: 17, fontWeight: '700' as const, lineHeight: 26 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 23 },
  caption: { fontSize: 13, fontWeight: '500' as const, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: '700' as const, lineHeight: 18 },
} as const;

/** The colour of a group of options. Always shown with an icon and a name, never alone. */
export type Tone = 'green' | 'blue' | 'violet' | 'amber' | 'rose' | 'red';
export type Tones = Record<Tone, { bg: string; fg: string }>;

export const lightTones: Tones = {
  green: { bg: '#E4EFE6', fg: '#2F6B45' },
  blue: { bg: '#E1EEF8', fg: '#1F6394' },
  violet: { bg: '#ECE8F8', fg: '#5E4B9C' },
  amber: { bg: '#FBEFD6', fg: '#8A5300' },
  rose: { bg: '#FBE6EA', fg: '#A63D57' },
  red: { bg: '#FBE4E2', fg: '#B52F27' },
};

export const darkTones: Tones = {
  green: { bg: '#26382A', fg: '#8CC796' },
  blue: { bg: '#1D3242', fg: '#8CC4EC' },
  violet: { bg: '#2E2944', fg: '#BBAAF0' },
  amber: { bg: '#3C301A', fg: '#EDBB62' },
  rose: { bg: '#40262D', fg: '#F2A0B3' },
  red: { bg: '#42231F', fg: '#FF9C95' },
};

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
  /** Behind the header, over the page. */
  glass: string;
  dangerText: string;
  dangerLine: string;
  /** Words on `warningSoft`. */
  warningText: string;
  warningLine: string;
  noticeText: string;
  noticeSoft: string;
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
  glass: 'rgba(246, 247, 242, 0.96)',
  dangerText: '#B52F27',
  dangerLine: 'rgba(163, 42, 34, 0.32)',
  warningText: '#7A4E00',
  warningLine: 'rgba(122, 78, 0, 0.32)',
  noticeText: '#78350F',
  noticeSoft: '#FFFBEB',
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
  glass: 'rgba(16, 20, 15, 0.94)',
  dangerText: '#FF8B84',
  dangerLine: 'rgba(255, 139, 132, 0.36)',
  warningText: '#F2C46D',
  warningLine: 'rgba(242, 196, 109, 0.36)',
  noticeText: '#FDE68A',
  noticeSoft: 'rgba(120, 53, 15, 0.35)',
};
