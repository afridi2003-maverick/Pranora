'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  deletePastChat,
  listPastChats,
  openPastChat,
  type AIMessageRow,
  type PastChat,
} from '@pranora/api';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { AlertCircle, Button, Modal, Trash2 } from '@pranora/ui';
import { useSession } from '@/hooks/useSession';

type Problem = 'failed' | 'deleteFailed';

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
  const { supabase, user } = useSession();
  const [chats, setChats] = useState<PastChat[] | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** The chat that is asked about before it is deleted. */
  const [askedId, setAskedId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) return;
    setProblem(null);
    try {
      setChats(await listPastChats(supabase, userId));
    } catch {
      setProblem('failed');
    }
  }, [supabase, userId]);
  useEffect(() => void load(), [load]);

  const attempt = async (step: () => Promise<void>, failure: Problem) => {
    setIsBusy(true);
    setProblem(null);
    try {
      await step();
    } catch {
      setProblem(failure);
    } finally {
      setIsBusy(false);
    }
  };
  const open = (id: string) =>
    attempt(async () => onOpen(id, await openPastChat(supabase, id)), 'failed');
  const remove = (id: string) =>
    attempt(async () => {
      await deletePastChat(supabase, id);
      setChats((old) => old?.filter((chat) => chat.id !== id) ?? null);
      setAskedId(null);
      onDeleted(id);
    }, 'deleteFailed');

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('ai:history.open')}
      description={t(canSave ? 'ai:history.note' : 'ai:history.paused')}
    >
      {problem && (
        <div role="alert" className="mb-3 space-y-3">
          <p className="flex items-start gap-2 text-base text-danger">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            {t(`ai:history.${problem}`)}
          </p>
          {!chats && (
            <Button variant="secondary" onClick={() => void load()}>
              {t('common:actions.retry')}
            </Button>
          )}
        </div>
      )}
      {!chats && !problem && (
        <p role="status" className="text-base text-content-secondary">
          {t('common:states.loading')}
        </p>
      )}
      {chats?.length === 0 && (
        <p className="text-base text-content-secondary">{t('ai:history.empty')}</p>
      )}
      <ul className="space-y-2">
        {chats?.map((chat) => (
          <li key={chat.id} className="rounded-2xl border border-stroke-subtle">
            <div className="flex items-center">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void open(chat.id)}
                className="min-h-[56px] min-w-0 flex-1 rounded-2xl px-4 py-2 text-left hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
              >
                <span className="line-clamp-2 break-words text-base font-semibold text-content-primary">
                  {chat.title}
                </span>
                <span className="text-sm text-content-secondary">
                  {formatDateTime(chat.createdAt, locale)}
                </span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setAskedId(chat.id)}
                aria-label={`${t('ai:history.delete')}: ${chat.title}`}
                title={t('ai:history.delete')}
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-content-secondary hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
              >
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {askedId === chat.id && (
              <div role="alert" className="space-y-3 border-t border-stroke-subtle p-4">
                <p className="text-base text-content-primary">{t('ai:history.confirm')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setAskedId(null)}>
                    {t('common:actions.cancel')}
                  </Button>
                  <Button variant="danger" disabled={isBusy} onClick={() => void remove(chat.id)}>
                    {t('common:actions.delete')}
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
