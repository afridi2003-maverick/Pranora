import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { TypedSupabaseClient } from '../../client.ts';
import type { AIMessageRow } from '../index.ts';
import { ChatSaver } from '../history.ts';

const say = (
  id: string,
  role: 'user' | 'assistant',
  content: string,
  more: Partial<AIMessageRow> = {}
) =>
  ({
    id,
    role,
    content,
    conversation_id: 'conv-active',
    is_voice: false,
    emergency_flag: false,
    handoff_flag: false,
    proposed_booking: null,
    created_at: '2026-12-31T10:00:00.000Z',
    ...more,
  }) as AIMessageRow;

/** Plays the two chat tables. */
function database() {
  const chats: Array<Record<string, unknown>> = [];
  const messages: Array<Record<string, unknown>> = [];
  const state = { isDown: false };
  const client = {
    from: (table: string) => ({
      insert: (rows: any) => {
        if (table === 'ai_messages') {
          if (state.isDown) return Promise.resolve({ error: { message: 'offline' } });
          messages.push(...rows);
          return Promise.resolve({ error: null });
        }
        chats.push(rows);
        return {
          select: () => ({
            single: async () => ({ data: { id: `chat-${chats.length}` }, error: null }),
          }),
        };
      },
    }),
  } as unknown as TypedSupabaseClient;
  return { client, chats, messages, state };
}

const greeting = say('msg-welcome', 'assistant', 'Hello');
const question = say('u1', 'user', 'What can a kitten eat?');
const answer = say('a1', 'assistant', 'Kitten food.');

test('a chat starts with the first question, and every message is stored once', async () => {
  const { client, chats, messages } = database();
  const saver = new ChatSaver(client, 'owner');
  await saver.save([greeting], 'bn');
  assert.equal(chats.length, 0);

  await saver.save([greeting, question], 'bn');
  await saver.save([greeting, question, answer], 'bn');
  await saver.save([greeting, question, { ...answer }], 'bn');
  assert.deepEqual(chats, [{ user_id: 'owner', locale: 'bn' }]);
  assert.deepEqual(
    messages.map((m) => m.content),
    ['What can a kitten eat?', 'Kitten food.']
  );
  assert.equal(saver.openChatId, 'chat-1');
});

test('messages of the same moment keep their order, and photos are not stored', async () => {
  const { client, messages } = database();
  await new ChatSaver(client, 'owner').save(
    [
      question,
      {
        ...answer,
        assessment: { observations: ['Red skin'], causes: [{ name: 'Fleas' }] } as never,
      },
      say('u2', 'user', 'Look', { photo: 'data:image/jpeg;base64,x' }),
    ],
    'en'
  );
  const times = messages.map((m) => String(m.created_at));
  assert.deepEqual([...new Set(times)].sort(), times);
  assert.equal(messages[1]!.content, 'Kitten food.\n• Red skin\n• Fleas');
  assert.ok(!JSON.stringify(messages).includes('base64'));
});

test('what could not be stored follows with the next message', async () => {
  mock.method(console, 'warn', () => {});
  const { client, chats, messages, state } = database();
  const saver = new ChatSaver(client, 'owner');
  state.isDown = true;
  await saver.save([question], 'bn');
  state.isDown = false;
  await saver.save([question, answer], 'bn');
  assert.equal(chats.length, 1);
  assert.equal(messages.length, 2);
});

test('an opened chat goes on, and a new one gets its own place', async () => {
  const { client, chats, messages } = database();
  const saver = new ChatSaver(client, 'owner');
  saver.open('old-chat', [question, answer]);
  const next = say('u2', 'user', 'And milk?');
  await saver.save([question, answer, next], 'bn');
  assert.deepEqual(
    messages.map((m) => [m.conversation_id, m.content]),
    [['old-chat', 'And milk?']]
  );
  saver.startNew();
  await saver.save([say('u3', 'user', 'My cow')], 'bn');
  assert.equal(chats.length, 1);
  assert.equal(messages[1]!.conversation_id, 'chat-1');
});
