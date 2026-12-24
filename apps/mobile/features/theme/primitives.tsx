import React, { createContext, forwardRef, useContext } from 'react';
import * as RN from 'react-native';
import { isKeptSurface, toDarkColor, type ColorRole } from './dark-color';
import { useTheme, type Palette } from './theme';

/**
 * React Native components that follow the app theme.
 * Screens keep the colours of the light design. In dark theme these components convert them, so every
 * screen supports both themes. Import them instead of the react-native ones in screens with fixed colours.
 */

const ROLES: Record<string, ColorRole> = {
  backgroundColor: 'background',
  color: 'text',
  borderColor: 'border',
  borderTopColor: 'border',
  borderBottomColor: 'border',
  borderLeftColor: 'border',
  borderRightColor: 'border',
};

/** True inside a button, badge or banner whose strong colour is the same in both themes. */
const OnKeptSurface = createContext(false);

function surfaceOf(style: unknown, palette: Palette): boolean | undefined {
  const color = (RN.StyleSheet.flatten(style as RN.StyleProp<RN.ViewStyle>) as RN.ViewStyle | undefined)?.backgroundColor;
  if (typeof color !== 'string') return undefined;
  // The theme's own colours always need theme text
  if (Object.values(palette).includes(color)) return false;
  if (isKeptSurface(color, palette)) return true;
  // Thin overlays belong to whatever is behind them
  return toDarkColor(color, 'background', palette) === color ? undefined : false;
}

function darkStyle(style: unknown, palette: Palette, keepText: boolean): Record<string, unknown> | undefined {
  const flat = RN.StyleSheet.flatten(style as RN.StyleProp<RN.ViewStyle>) as Record<string, unknown> | undefined;
  if (!flat) return flat;
  const next = { ...flat };
  for (const key in ROLES) {
    const value = next[key];
    if (key === 'color' && keepText) continue;
    if (typeof value === 'string') next[key] = toDarkColor(value, ROLES[key]!, palette);
  }
  // Borders without a colour are drawn black
  if (next.borderWidth && !next.borderColor) next.borderColor = palette.borderMedium;
  return next;
}

/** Colour props that are not part of a style. */
const COLOR_PROPS: Record<string, ColorRole> = { color: 'text', placeholderTextColor: 'text' };

function themed<C extends React.ComponentType<any>>(Component: C): C {
  const Base = Component as React.ComponentType<any>;
  const Themed = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    const { theme, colors } = useTheme();
    const inherited = useContext(OnKeptSurface);
    if (theme === 'light') return <Base {...props} ref={ref} />;

    const next: Record<string, unknown> = { ...props };
    const { style } = props;
    const own = typeof style === 'function' ? undefined : surfaceOf(style, colors);
    const keepText = own ?? inherited;
    next.style =
      typeof style === 'function'
        ? (state: unknown) => darkStyle((style as (s: unknown) => unknown)(state), colors, keepText)
        : darkStyle(style, colors, keepText);
    if (props.contentContainerStyle) next.contentContainerStyle = darkStyle(props.contentContainerStyle, colors, keepText);
    for (const key in COLOR_PROPS) {
      const value = props[key];
      if (key === 'color' && keepText) continue;
      if (typeof value === 'string') next[key] = toDarkColor(value, COLOR_PROPS[key]!, colors);
    }
    // Always wrapped: adding or removing the provider when a colour changes would remount the children
    return (
      <OnKeptSurface.Provider value={keepText}>
        <Base {...next} ref={ref} />
      </OnKeptSurface.Provider>
    );
  });
  Themed.displayName = `Themed(${Component.displayName ?? Component.name})`;
  return Themed as unknown as C;
}

const InsideText = createContext(false);
const ThemedText = themed(RN.Text);

/** Text without its own colour is black by default, so give it the theme colour unless its parent Text has one. */
export const Text = forwardRef<RN.Text, RN.TextProps>(({ style, ...props }, ref) => {
  const { colors } = useTheme();
  const nested = useContext(InsideText);
  return (
    <InsideText.Provider value>
      <ThemedText {...props} ref={ref} style={nested ? style : [{ color: colors.text }, style]} />
    </InsideText.Provider>
  );
}) as unknown as typeof RN.Text;
(Text as React.ComponentType).displayName = 'Text';

const ThemedTextInput = themed(RN.TextInput);
export const TextInput = forwardRef<RN.TextInput, RN.TextInputProps>(({ style, ...props }, ref) => {
  const { colors } = useTheme();
  return (
    <ThemedTextInput
      placeholderTextColor={colors.textDisabled}
      {...props}
      ref={ref}
      style={[{ color: colors.text }, style]}
    />
  );
}) as unknown as typeof RN.TextInput;
(TextInput as React.ComponentType).displayName = 'TextInput';

export const View = themed(RN.View);
const ThemedScrollView = themed(RN.ScrollView);
/** A horizontal row of chips keeps its own height; by default it stretches or gets cut off inside a column. */
export const ScrollView = forwardRef<RN.ScrollView, RN.ScrollViewProps>(({ style, ...props }, ref) => (
  <ThemedScrollView {...props} ref={ref} style={props.horizontal ? [{ flexGrow: 0, flexShrink: 0 }, style] : style} />
)) as unknown as typeof RN.ScrollView;
(ScrollView as React.ComponentType).displayName = 'ScrollView';
const ThemedSafeAreaView = themed(RN.SafeAreaView);
/** Whole screens: a pale tint fills the page in light theme, but the page is plain in dark theme. */
export const SafeAreaView = forwardRef<RN.SafeAreaView, RN.ViewProps>(({ style, ...props }, ref) => {
  const { theme, colors } = useTheme();
  const page = theme === 'dark' ? [style, { backgroundColor: colors.bg }] : style;
  return <ThemedSafeAreaView {...props} ref={ref as never} style={page} />;
}) as unknown as typeof RN.SafeAreaView;
(SafeAreaView as React.ComponentType).displayName = 'SafeAreaView';
export const KeyboardAvoidingView = themed(RN.KeyboardAvoidingView);
export const TouchableOpacity = themed(RN.TouchableOpacity as unknown as React.ComponentType<RN.TouchableOpacityProps>);
export const Pressable = themed(RN.Pressable as unknown as React.ComponentType<RN.PressableProps>);
export const FlatList = themed(RN.FlatList as unknown as React.ComponentType<any>) as unknown as typeof RN.FlatList;
export const ActivityIndicator = themed(RN.ActivityIndicator);
