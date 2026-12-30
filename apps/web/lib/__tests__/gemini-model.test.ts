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

/** Runs the waits between tries without really waiting. */
async function withoutWaiting<T>(run: () => Promise<T>): Promise<T> {
  mock.timers.enable({ apis: ['setTimeout'] });
  let done = false;
  const result = run().finally(() => {
    done = true;
  });
  while (!done) {
    await new Promise((resolve) => setImmediate(resolve));
    mock.timers.tick(500);
  }
  mock.timers.reset();
  return result;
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
    assert.deepEqual(await askGemini(question, 'test-key'), { answer: { reply: 'ok' } });
    assert.equal(fetchMock.mock.callCount(), 1);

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

  test('stops at a refused key and names the reason without the key', async () => {
    const log = mock.method(console, 'error', () => {});
    const fetchMock = answerWith(403, {
      error: { status: 'PERMISSION_DENIED', message: 'test-key refused' },
    });
    const result = await askGemini(question, 'test-key');
    assert.deepEqual(result, { failure: 'gemini-3.5-flash-lite 403 PERMISSION_DENIED' });
    assert.equal(fetchMock.mock.callCount(), 1);
    assert.ok(!JSON.stringify(log.mock.calls.map((c) => c.arguments)).includes('test-key'));
  });

  const good = {
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"a":1}' }] } }],
  };

  test('asks the second model when the first gives no usable answer', async () => {
    const failures: [number, unknown][] = [
      [400, { error: { status: 'INVALID_ARGUMENT' } }],
      [429, {}],
      [503, {}],
      [200, { promptFeedback: { blockReason: 'SAFETY' } }],
      [200, { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{' }] } }] }],
      [200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'no json' }] } }] }],
    ];
    for (const [status, body] of failures) {
      const sent: { url: string; body: string }[] = [];
      const fetchMock = mock.method(
        globalThis,
        'fetch',
        async (url: unknown, init?: RequestInit) => {
          sent.push({ url: String(url), body: String(init?.body) });
          return sent.length > 1
            ? new Response(JSON.stringify(good))
            : new Response(JSON.stringify(body), { status });
        }
      );
      assert.deepEqual(await askGemini(question, 'test-key'), { answer: { a: 1 } });
      assert.equal(new Set(sent.map((s) => s.url)).size, 2);
      // The second request does not depend on Google accepting the schema
      assert.equal(JSON.parse(sent[1]!.body).generationConfig.responseJsonSchema, undefined);
      fetchMock.mock.restore();
    }
  });

  test('does not wait for a slow first model, and stops it once there is an answer', async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    let firstStopped = false;
    let calls = 0;
    mock.method(globalThis, 'fetch', (_url: unknown, init?: RequestInit) => {
      calls += 1;
      if (calls > 1) return Promise.resolve(new Response(JSON.stringify(good)));
      return new Promise((_resolve, reject) => {
        init!.signal!.addEventListener('abort', () => {
          firstStopped = true;
          reject(new DOMException('stopped', 'AbortError'));
        });
      });
    });
    const result = askGemini(question, 'test-key');
    assert.equal(calls, 1);
    mock.timers.tick(6_000);
    assert.deepEqual(await result, { answer: { a: 1 } });
    assert.equal(calls, 2);
    assert.ok(firstStopped);
    mock.timers.reset();
  });

  test('tries again when both models are busy at first', async () => {
    let calls = 0;
    mock.method(globalThis, 'fetch', async () => {
      calls += 1;
      return calls > 3
        ? new Response(JSON.stringify(good))
        : new Response(JSON.stringify({ error: { status: 'UNAVAILABLE' } }), { status: 503 });
    });
    const result = await withoutWaiting(() => askGemini(question, 'test-key'));
    assert.deepEqual(result, { answer: { a: 1 } });
    assert.equal(calls, 4);
  });

  test('stops after three tries per model and names both reasons', async () => {
    mock.method(console, 'error', () => {});
    const fetchMock = answerWith(503, { error: { status: 'UNAVAILABLE' } });
    assert.deepEqual(await withoutWaiting(() => askGemini(question, 'test-key')), {
      failure: 'gemini-3.5-flash-lite 503 UNAVAILABLE; gemini-3.8-flash 503 UNAVAILABLE',
    });
    assert.equal(fetchMock.mock.callCount(), 6);
  });

  test('does not repeat a request that Google calls wrong', async () => {
    mock.method(console, 'error', () => {});
    const fetchMock = answerWith(400, { error: { status: 'INVALID_ARGUMENT' } });
    await withoutWaiting(() => askGemini(question, 'test-key'));
    assert.equal(fetchMock.mock.callCount(), 2);
  });
});
