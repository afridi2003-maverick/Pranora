import React from 'react';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { AppButton } from '../../components/ui';

interface JoinCallButtonProps {
  /** Which call: an online consultation, or an online visit from a booking. */
  kind: 'consult' | 'booking';
  id: string;
  /** Read out after "Join", so several buttons on one screen can be told apart. */
  who?: string | null;
}

export function JoinCallButton({ kind, id, who }: JoinCallButtonProps) {
  const { t } = useLocale();
  const router = useRouter();
  const label = t('calls:room.join');
  return (
    <AppButton
      title={label}
      accessibilityLabel={who ? `${label}: ${who}` : label}
      // navigate, not push: the same room must not be open twice
      onPress={() => router.navigate(`/calls/room?${kind}=${id}` as never)}
    />
  );
}
