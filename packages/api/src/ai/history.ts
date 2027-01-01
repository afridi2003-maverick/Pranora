import type { TypedSupabaseClient } from '../client';
import type { AIMessageRow } from './index.ts';

export interface PastChat {
  id: string;
  createdAt: string;
  /** The first question. */
  title: string;
}

/** Past chats shown in the list. */
const LIST_LIMIT = 30;
/** Newest messages opened from one chat. */
const MESSAGE_LIMIT = 200;

// The chat tables are not in the generated types
type AnyClient = { from: (table: string) => any };
const db = (client: TypedSupabaseClient) => client as unknown as AnyClient;

const isGreeting = (message: AIMessageRow) => /^(msg-)?welcome/.test(message.id);

/** The words of a message. Cards are not stored, so what the AI saw in a photo is added as text. */
function wordsOf({ content, assessment }: AIMessageRow): string {
  const seen = [
    ...(assessment?.observations ?? []),
    ...(assessment?.causes.map((c) => c.name) ?? []),
  ];
  return [content, ...seen.map((line) => `• ${line}`)].join('\n');
}

/** The person's own chats, newest first. */
export async function listPastChats(
  client: TypedSupabaseClient,
  userId: string
): Promise<PastChat[]> {
  const { data, error } = await db(client)
    .from('ai_conversations')
    .select('id, created_at, ai_messages(content)')
    .eq('user_id', userId)
    .eq('ai_messages.role', 'user')
    .order('created_at', { ascending: false })
    .order('created_at', { referencedTable: 'ai_messages', ascending: true })
    .limit(1, { referencedTable: 'ai_messages' })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return (
    data as Array<{ id: string; created_at: string; ai_messages: Array<{ content: string }> }>
  )
    .filter((row) => row.ai_messages.length > 0)
    .map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      title: row.ai_messages[0]!.content.slice(0, 120),
    }));
}

/** The messages of one chat, oldest first. */
export async function openPastChat(
  client: TypedSupabaseClient,
  chatId: string
): Promise<AIMessageRow[]> {
  const { data, error } = await db(client)
    .from('ai_messages')
    .select('id, conversation_id, role, content, is_voice, emergency_flag, created_at')
    .eq('conversation_id', chatId)
    .order('created_at', { ascending: false })
    .limit(MESSAGE_LIMIT);
  if (error) throw error;
  return (data as AIMessageRow[]).reverse().map((row) => ({
    ...row,
    handoff_flag: false,
    proposed_booking: null,
  }));
}

/** Deletes the chat with all its messages, for good. */
export async function deletePastChat(client: TypedSupabaseClient, chatId: string): Promise<void> {
  // Without the select a chat that was not deleted looks like a success
  const { data, error } = await db(client)
    .from('ai_conversations')
    .delete()
    .eq('id', chatId)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('The chat was not deleted');
}

/**
 * Stores the open chat while it goes on. A message that could not be stored is sent again with the next one,
 * so a bad connection does not disturb the chat. Photos, clinics and bookings are not stored.
 */
export class ChatSaver {
  private chatId: string | null = null;
  private stored = new Set<string>();
  private lastTime = 0;
  private queue: Promise<void> = Promise.resolve();

  private readonly client: TypedSupabaseClient;
  private readonly userId: string;

  constructor(client: TypedSupabaseClient, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  get openChatId(): string | null {
    return this.chatId;
  }

  /** The next message starts a new chat. */
  startNew(): void {
    this.open(null, []);
  }

  /** The next message is added to this chat. */
  open(chatId: string | null, messages: AIMessageRow[]): void {
    this.afterwards(() => {
      this.chatId = chatId;
      this.stored = new Set(messages.map((message) => message.id));
      this.lastTime = 0;
    });
  }

  /** Stores what is new in the open chat. A chat begins with the person's first question. */
  save(messages: AIMessageRow[], locale: 'bn' | 'en'): Promise<void> {
    return this.afterwards(() => this.store(messages, locale));
  }

  private afterwards(step: () => void | Promise<void>): Promise<void> {
    this.queue = this.queue.then(step).catch((error: unknown) => {
      console.warn('[chat] could not be saved', (error as { message?: string })?.message ?? '');
    });
    return this.queue;
  }

  private async store(messages: AIMessageRow[], locale: 'bn' | 'en') {
    const fresh = messages.filter(
      (m) => !isGreeting(m) && !this.stored.has(m.id) && wordsOf(m).trim()
    );
    if (!fresh.length || (!this.chatId && !fresh.some((m) => m.role === 'user'))) return;

    if (!this.chatId) {
      const { data, error } = await db(this.client)
        .from('ai_conversations')
        .insert({ user_id: this.userId, locale })
        .select('id')
        .single();
      if (error) throw error;
      this.chatId = data.id as string;
    }
    const rows = fresh.map((message) => {
      // Messages of a call are made in the same moment, and the time is their order
      this.lastTime = Math.max(this.lastTime + 1, new Date(message.created_at).getTime());
      return {
        conversation_id: this.chatId,
        role: message.role,
        content: wordsOf(message),
        is_voice: message.is_voice,
        emergency_flag: message.emergency_flag,
        created_at: new Date(this.lastTime).toISOString(),
      };
    });
    const { error } = await db(this.client).from('ai_messages').insert(rows);
    if (error) throw error;
    fresh.forEach((message) => this.stored.add(message.id));
  }
}
