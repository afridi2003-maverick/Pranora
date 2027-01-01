import { useEffect, useMemo, useRef } from 'react';
import { ChatSaver, type AIMessageRow } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { useSession } from '../../hooks/useSession';

/**
 * The same as useSavedChat on the web: keeps the open chat in the person's account. Null for visitors.
 * Without canSave nothing new is stored, and saved chats can still be opened and deleted.
 */
export function useSavedChat(messages: AIMessageRow[], canSave: boolean): ChatSaver | null {
  const { supabase, user } = useSession();
  const { locale } = useLocale();
  const userId = user?.id;
  const saver = useMemo(
    () => (supabase && userId ? new ChatSaver(supabase, userId) : null),
    [supabase, userId]
  );
  const current = useRef<ChatSaver | null>(null);

  useEffect(() => {
    // What was written before signing in, or by someone else on this phone, stays out of this account
    if (saver && current.current !== saver) saver.open(null, messages);
    current.current = saver;
    if (canSave) void saver?.save(messages, locale === 'en' ? 'en' : 'bn');
  }, [saver, messages, locale, canSave]);

  return saver;
}
