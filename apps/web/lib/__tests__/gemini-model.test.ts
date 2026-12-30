import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';
import { askGemini } from '../geminiModel.ts';

const question = {
  system: 'rules',
  history: [
    { role: 'user' as const, text: 'hi' },
    { role: 'assistant' as const, text: 'hello' },
  ],
  texts: ['language', 'message'],
  photo: 'cGhvdG8=',
  schema: { $schema: 'x', type: 'object' },
};

function answerWith(status: number, body: unknown) {
  return mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify(body), { status })
  );
}

describe('Gemini answers for the assistant', () => {
  afterEach(() => mock.restoreAll());

  test('sends the chat, the photo and the schema, with the key only in a header', async () => {
    const fetchMock = answerWith(200, {
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [{ text: 'thinking', thought: true }, { text: '{"reply":' }, { text: '"ok"}' }],
          },
        },
      ],
    });
    assert.deepEqual(await askGemini(question, 'test-key'), { reply: 'ok' });

    const [url, init] = fetchMock.mock.calls[0]!.arguments as unknown as [string, RequestInit];
    assert.ok(!url.includes('test-key'));
    assert.equal((init.headers as Record<string, string>)['x-goog-api-key'], 'test-key');
    const sent = JSON.parse(String(init.body));
    assert.deepEqual(
      sent.contents.map((c: { role: string }) => c.role),
      ['user', 'model', 'user']
    );
    assert.equal(sent.contents[2].parts[0].inlineData.data, 'cGhvdG8=');
    assert.deepEqual(sent.generationConfig.responseJsonSchema, { type: 'object' });
  });

  test('gives no answer when the key is refused, the reply is blocked or the text is not JSON', async () => {
    const log = mock.method(console, 'error', () => {});
    const replies: [number, unknown][] = [
      [403, { error: { message: 'test-key refused' } }],
      [200, { promptFeedback: { blockReason: 'SAFETY' } }],
      [200, { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{' }] } }] }],
      [200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'no json' }] } }] }],
    ];
    for (const [status, body] of replies) {
      const fetchMock = answerWith(status, body);
      assert.equal(await askGemini(question, 'test-key'), null);
      fetchMock.mock.restore();
    }
    assert.ok(!JSON.stringify(log.mock.calls.map((c) => c.arguments)).includes('test-key'));
  });
});
