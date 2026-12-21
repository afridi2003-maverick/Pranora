import React from 'react';
import { View } from 'react-native';

export type AppIconName =
  | 'home'
  | 'paw'
  | 'clinic'
  | 'services'
  | 'emergency'
  | 'sparkles'
  | 'vaccine'
  | 'video'
  | 'bell'
  | 'book'
  | 'training'
  | 'walk'
  | 'heart'
  | 'shop'
  | 'chevron-right'
  | 'close'
  | 'sun'
  | 'moon'
  | 'phone'
  | 'calendar'
  | 'check'
  | 'warning'
  | 'map-pin'
  | 'globe';

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
}

/**
 * Zero-dependency geometric native icon set so icons render crisply and
 * identically across iOS, Android, and Web with full light/dark theme support.
 */
export function AppIcon({ name, size = 20, color = '#2F6B45' }: AppIconProps) {
  const s = size / 24;

  switch (name) {
    case 'paw':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 18 * s, height: 16 * s, position: 'relative' }}>
            <View style={{ position: 'absolute', left: 1 * s, top: 3.5 * s, width: 3.6 * s, height: 4.8 * s, borderRadius: 2 * s, backgroundColor: color }} />
            <View style={{ position: 'absolute', left: 5.2 * s, top: 0.5 * s, width: 3.6 * s, height: 5 * s, borderRadius: 2 * s, backgroundColor: color }} />
            <View style={{ position: 'absolute', right: 5.2 * s, top: 0.5 * s, width: 3.6 * s, height: 5 * s, borderRadius: 2 * s, backgroundColor: color }} />
            <View style={{ position: 'absolute', right: 1 * s, top: 3.5 * s, width: 3.6 * s, height: 4.8 * s, borderRadius: 2 * s, backgroundColor: color }} />
            <View style={{ position: 'absolute', left: 4 * s, bottom: 0.5 * s, width: 10 * s, height: 7.5 * s, borderRadius: 5 * s, backgroundColor: color }} />
          </View>
        </View>
      );

    case 'home':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: 0,
              height: 0,
              borderLeftWidth: 9 * s,
              borderRightWidth: 9 * s,
              borderBottomWidth: 7.5 * s,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: color,
            }}
          />
          <View
            style={{
              width: 13 * s,
              height: 9 * s,
              borderBottomLeftRadius: 2 * s,
              borderBottomRightRadius: 2 * s,
              borderWidth: 2 * s,
              borderTopWidth: 0,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'flex-end',
            }}
          >
            <View style={{ width: 4 * s, height: 5 * s, backgroundColor: color, borderTopLeftRadius: 1.5 * s, borderTopRightRadius: 1.5 * s }} />
          </View>
        </View>
      );

    case 'clinic':
    case 'emergency':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: 18 * s,
              height: 18 * s,
              borderRadius: name === 'emergency' ? 9 * s : 5 * s,
              borderWidth: 2 * s,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ position: 'absolute', width: 9 * s, height: 2.2 * s, borderRadius: 1.1 * s, backgroundColor: color }} />
            <View style={{ position: 'absolute', width: 2.2 * s, height: 9 * s, borderRadius: 1.1 * s, backgroundColor: color }} />
          </View>
        </View>
      );

    case 'services':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', gap: 3 * s }}>
          <View style={{ flexDirection: 'row', gap: 3 * s }}>
            <View style={{ width: 6.5 * s, height: 6.5 * s, borderRadius: 2 * s, borderWidth: 1.8 * s, borderColor: color }} />
            <View style={{ width: 6.5 * s, height: 6.5 * s, borderRadius: 2 * s, borderWidth: 1.8 * s, borderColor: color }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 3 * s }}>
            <View style={{ width: 6.5 * s, height: 6.5 * s, borderRadius: 2 * s, borderWidth: 1.8 * s, borderColor: color }} />
            <View style={{ width: 6.5 * s, height: 6.5 * s, borderRadius: 2 * s, backgroundColor: color }} />
          </View>
        </View>
      );

    case 'chevron-right':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: 7.5 * s,
              height: 7.5 * s,
              borderTopWidth: 2 * s,
              borderRightWidth: 2 * s,
              borderColor: color,
              transform: [{ rotate: '45deg' }, { translateX: -1.5 * s }],
            }}
          />
        </View>
      );

    case 'close':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', width: 14 * s, height: 2 * s, borderRadius: 1 * s, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />
          <View style={{ position: 'absolute', width: 14 * s, height: 2 * s, borderRadius: 1 * s, backgroundColor: color, transform: [{ rotate: '-45deg' }] }} />
        </View>
      );

    case 'sun':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 10 * s, height: 10 * s, borderRadius: 5 * s, borderWidth: 2 * s, borderColor: color }} />
        </View>
      );

    case 'moon':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 13 * s, height: 13 * s, borderRadius: 6.5 * s, borderWidth: 2.2 * s, borderColor: color, borderRightColor: 'transparent', transform: [{ rotate: '-35deg' }] }} />
        </View>
      );

    case 'bell':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 12 * s, height: 11 * s, borderTopLeftRadius: 6 * s, borderTopRightRadius: 6 * s, borderWidth: 2 * s, borderColor: color }} />
          <View style={{ width: 16 * s, height: 2 * s, borderRadius: 1 * s, backgroundColor: color, marginTop: 1 * s }} />
          <View style={{ width: 4 * s, height: 2.5 * s, borderBottomLeftRadius: 2 * s, borderBottomRightRadius: 2 * s, backgroundColor: color, marginTop: 1 * s }} />
        </View>
      );

    case 'check':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              width: 11 * s,
              height: 6 * s,
              borderLeftWidth: 2.2 * s,
              borderBottomWidth: 2.2 * s,
              borderColor: color,
              transform: [{ rotate: '-45deg' }, { translateY: -1.5 * s }],
            }}
          />
        </View>
      );

    case 'sparkles':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 12 * s, height: 12 * s, borderRadius: 2 * s, borderWidth: 2 * s, borderColor: color, transform: [{ rotate: '45deg' }] }} />
          <View style={{ position: 'absolute', width: 4 * s, height: 4 * s, borderRadius: 2 * s, backgroundColor: color }} />
        </View>
      );

    case 'map-pin':
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 12 * s, height: 12 * s, borderRadius: 6 * s, borderWidth: 2 * s, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 4 * s, height: 4 * s, borderRadius: 2 * s, backgroundColor: color }} />
          </View>
          <View style={{ width: 2.5 * s, height: 4 * s, backgroundColor: color, marginTop: -1 * s, borderBottomLeftRadius: 2 * s, borderBottomRightRadius: 2 * s }} />
        </View>
      );

    default:
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 14 * s, height: 14 * s, borderRadius: 4 * s, borderWidth: 2 * s, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 5 * s, height: 5 * s, borderRadius: 2.5 * s, backgroundColor: color }} />
          </View>
        </View>
      );
  }
}
