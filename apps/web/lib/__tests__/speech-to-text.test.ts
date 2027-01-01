import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { writeDownSpeech } from '../speechToText.ts';

afterEach(() => mock.restoreAll());

/** Plays Google. */
const google = (status: number, text: string) =>
  mock.method(globalThis, 'fetch', async () =>
    Response.json(
      { candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] },
      { status }
    )
  );

test('sends the recording as M4A and returns the spoken words', async () => {
  const calls = google(200, JSON.stringify({ text: ' আমার বিড়াল খাচ্ছে না ' }));
  assert.equal(await writeDownSpeech('QUJD', 'bn', 'invented-key'), 'আমার বিড়াল খাচ্ছে না');
  const body = JSON.parse(String(calls.mock.calls[0]!.arguments[1]?.body));
  assert.deepEqual(body.contents[0].parts[0], {
    inlineData: { mimeType: 'audio/m4a', data: 'QUJD' },
  });
});

test('silence is empty, and a refused request is no answer', async () => {
  google(200, JSON.stringify({ text: '' }));
  assert.equal(await writeDownSpeech('QUJD', 'en', 'invented-key'), '');
  mock.restoreAll();
  mock.method(console, 'error', () => {});
  google(403, '');
  assert.equal(await writeDownSpeech('QUJD', 'en', 'invented-key'), null);
});
