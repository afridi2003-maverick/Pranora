import React, { useEffect, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { formatNumber, useLocale } from '@pranora/i18n';

/** How long the two people have been connected. */
export function CallTimer({ since, style }: { since: number; style?: StyleProp<TextStyle> }) {
  const { t, locale } = useLocale();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const two = (n: number) => formatNumber(n, locale).padStart(2, formatNumber(0, locale));
  const time = `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
  return (
    <Text style={style} accessibilityLabel={`${t('calls:room.duration')} ${time}`}>
      {time}
    </Text>
  );
}
