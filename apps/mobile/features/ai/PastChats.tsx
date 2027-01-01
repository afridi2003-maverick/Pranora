import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import {
  deletePastChat,
  listPastChats,
  openPastChat,
  type AIMessageRow,
  type PastChat,
} from '@pranora/api';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { AppBottomSheet, AppButton } from '../../components/ui';
import { useSession } from '../../hooks/useSession';
import { Trash2 } from '../../lib/icons';
import { useTheme } from '../../theme/ThemeProvider';

/** The person's saved chats: open one to go on with it, or delete it. */
export function PastChats({
  canSave,
  onClose,
  onOpen,
  onDeleted,
}: {
  canSave: boolean;
  onClose: () => void;
  onOpen: (id: string, messages: AIMessageRow[]) => void;
  onDeleted: (id: string) => void;
}) {
  const { t, locale } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();
  const { supabase, user } = useSession();
  const [chats, setChats] = useState<PastChat[] | null>(null);
  const [problem, setProblem] = useState<'failed' | 'deleteFailed' | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!supabase || !userId) return;
    setProblem(null);
    try {
      setChats(await listPastChats(supabase, userId));
    } catch {
      setProblem('failed');
    }
  }, [supabase, userId]);
  useEffect(() => void load(), [load]);

  const open = async (id: string) => {
    if (!supabase) return;
    setIsBusy(true);
    setProblem(null);
    try {
      onOpen(id, await openPastChat(supabase, id));
    } catch {
      setProblem('failed');
      setIsBusy(false);
    }
  };
  const remove = async (id: string) => {
    if (!supabase) return;
    setIsBusy(true);
    setProblem(null);
    try {
      await deletePastChat(supabase, id);
      setChats((old) => old?.filter((chat) => chat.id !== id) ?? null);
      onDeleted(id);
    } catch {
      setProblem('deleteFailed');
    } finally {
      setIsBusy(false);
    }
  };
  const askToRemove = (id: string) =>
    Alert.alert(t('ai:history.delete'), t('ai:history.confirm'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('common:actions.delete'), style: 'destructive', onPress: () => void remove(id) },
    ]);
  const muted = { ...typography.body, color: colors.textMuted };

  return (
    <AppBottomSheet visible onClose={onClose} title={t('ai:history.open')}>
      <View style={{ gap: spacing.md, padding: spacing.lg }}>
        <Text style={muted}>{t(canSave ? 'ai:history.note' : 'ai:history.paused')}</Text>
        {problem && (
          <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.dangerText }}>
            {t(`ai:history.${problem}`)}
          </Text>
        )}
        {!chats && problem && (
          <AppButton
            variant="secondary"
            title={t('common:actions.retry')}
            onPress={() => void load()}
          />
        )}
        {!chats && !problem && <ActivityIndicator color={colors.accent} />}
        {chats?.length === 0 && <Text style={muted}>{t('ai:history.empty')}</Text>}
        {chats?.map((chat) => (
          <View
            key={chat.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: radius.card,
            }}
          >
            <Pressable
              accessibilityRole="button"
              disabled={isBusy}
              onPress={() => void open(chat.id)}
              style={{ flex: 1, minHeight: 56, padding: spacing.md }}
            >
              <Text numberOfLines={2} style={{ ...typography.h3, color: colors.text }}>
                {chat.title}
              </Text>
              <Text style={{ ...typography.caption, color: colors.textMuted }}>
                {formatDateTime(chat.createdAt, locale)}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('ai:history.delete')}: ${chat.title}`}
              disabled={isBusy}
              onPress={() => askToRemove(chat.id)}
              style={{ width: 48, height: 56, alignItems: 'center', justifyContent: 'center' }}
            >
              <Trash2 size={20} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </View>
    </AppBottomSheet>
  );
}
