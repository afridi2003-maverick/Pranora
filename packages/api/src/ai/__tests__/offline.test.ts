import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOfflineMessages, cleanOfflineReply } from '../offline.ts';

test('offline AI: roles alternate after the system rules, whatever the history looks like', () => {
  const messages = buildOfflineMessages({
    text: 'What about rice?',
    locale: 'en',
    history: [
      { role: 'assistant', text: 'Hello' },
      { role: 'user', text: 'unanswered' },
      { role: 'user', text: 'one' },
      { role: 'assistant', text: 'answer one' },
      { role: 'assistant', text: 'extra' },
      { role: 'user', text: 'two' },
      { role: 'assistant', text: 'answer two' },
    ],
  });
  assert.deepEqual(
    messages.map((m) => m.role),
    ['system', 'user', 'assistant', 'user', 'assistant', 'user']
  );
  assert.equal(messages.at(-1)!.content, 'What about rice?');
});

test('offline AI: the prompt stays short and leaves contact details out', () => {
  const long = 'আ'.repeat(5000);
  const messages = buildOfflineMessages({
    text: `01712345678 ${long}`,
    locale: 'bn',
    knowledge: long,
    history: Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: long }) as const),
  });
  assert.ok(messages.reduce((sum, m) => sum + m.content.length, 0) < 5000);
  assert.ok(!messages.at(-1)!.content.includes('01712345678'));
  assert.match(messages[0]!.content, /Bangla/);
});

test('offline AI: medicine advice, markup and cut sentences are removed', () => {
  assert.equal(cleanOfflineReply('**Rest** helps. Give 5 mg paracetamol.'), 'Rest helps.');
  assert.equal(cleanOfflineReply('Keep the wound clean. Then you shou', true), 'Keep the wound clean.');
  assert.equal(cleanOfflineReply('Give 5 ml ibuprofen.'), null);
  assert.equal(cleanOfflineReply('<end_of_turn>'), null);
});
