import { useTheme as useAppTheme } from '../features/theme/theme';
import { darkColors, lightColors, radius, spacing, typography, type ThemeColors } from './tokens';

interface ThemeTokens {
  mode: 'light' | 'dark';
  isDark: boolean;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  toggleTheme: () => void;
}

/** Design tokens for components/ui. The chosen theme itself lives in features/theme, so the whole app switches together. */
export function useTheme(): ThemeTokens {
  const { theme, toggleTheme } = useAppTheme();
  const isDark = theme === 'dark';
  return { mode: theme, isDark, colors: isDark ? darkColors : lightColors, spacing, radius, typography, toggleTheme };
}
