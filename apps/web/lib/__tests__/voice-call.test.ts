import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';
import { costInDollars } from '../../features/voice-call/callCost.ts';
import { connectVoiceCall } from '../voiceCall.ts';

const CALLER = { locale: 'bn' as const };
const KEY = 'invented-key';

/** Plays Google: one answer for each step, in order. */
function google(...answers: Array<[status: number, body: unknown]>) {
  mock.method(console, 'error', () => {});
  let step = 0;
  return mock.method(globalThis, 'fetch', async () => {
    const [status, body] = answers[step++]!;
    return new Response(JSON.stringify(body), { status });
  });
}

describe('Voice call with the AI', () => {
  afterEach(() => mock.restoreAll());

  test('creates a Bangla call and connects with a token instead of the key', async () => {
    const calls = google(
      [200, { id: 'v1_a' }],
      [200, { auth_token: 'auth_tokens/ab' }],
      [200, { answer_sdp: 'v=0 b' }]
    );
    assert.deepEqual(await connectVoiceCall('v=0 a', CALLER, KEY), { answer: 'v=0 b' });

    const sent = calls.mock.calls.map(({ arguments: [url, init] }) => ({
      url: String(url),
      headers: JSON.stringify(init?.headers),
      body: JSON.parse(String(init?.body)),
    }));
    assert.equal(sent[0]!.body.store, false);
    assert.equal(sent[0]!.body.generation_config.speech_config[0].language, 'bn');
    assert.match(sent[0]!.body.system_instruction, /Never name a medicine/);
    assert.match(sent[1]!.url, /\/interactions\/v1_a\/auth_tokens$/);
    assert.match(sent[2]!.url, /\/v1_a:webrtc\?auth_token=auth_tokens%2Fab$/);
    assert.deepEqual(sent[2]!.body, { offer_sdp: 'v=0 a' });
    assert.ok(!sent[2]!.headers.includes(KEY));
    assert.ok(sent.every(({ url }) => !url.includes(KEY)));
  });

  test('speaks English to someone who reads the site in English, and knows a shared pet', async () => {
    const calls = google([200, { id: 'a' }], [200, { auth_token: 'b' }], [200, { answer_sdp: 'v=0' }]);
    await connectVoiceCall('v=0', { locale: 'en', pet: { species: 'cat', ageMonths: 5 } }, KEY);
    const body = JSON.parse(String(calls.mock.calls[0]!.arguments[1]?.body));
    assert.equal(body.generation_config.speech_config[0].language, 'en-US');
    assert.match(body.system_instruction, /Speak plain English/);
    assert.match(body.system_instruction, /cat, 5 months old/);
  });

  test('tries once more when Google is busy', async () => {
    const busy: [number, unknown] = [503, { error: { status: 'UNAVAILABLE' } }];
    google(busy, [200, { id: 'a' }], [200, { auth_token: 'b' }], [200, { answer_sdp: 'v=0 b' }]);
    assert.deepEqual(await connectVoiceCall('v=0', CALLER, KEY), { answer: 'v=0 b' });
    mock.restoreAll();
    const calls = google(busy, busy);
    assert.deepEqual(await connectVoiceCall('v=0', CALLER, KEY), { failure: 'create: 503 UNAVAILABLE' });
    assert.equal(calls.mock.callCount(), 2);
  });

  test('says which step failed and stops there', async () => {
    const busy = google([200, { id: 'v1_a' }], [503, { error: { status: 'UNAVAILABLE', message: 'secret' } }]);
    assert.deepEqual(await connectVoiceCall('v=0', CALLER, KEY), { failure: 'token: 503 UNAVAILABLE' });
    assert.equal(busy.mock.callCount(), 2);
    mock.restoreAll();
    google([200, {}]);
    assert.deepEqual(await connectVoiceCall('v=0', CALLER, KEY), { failure: 'create: wrong shape' });
  });
});

describe('Cost of a voice call', () => {
  const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-9, `${value}`);

  test('counts sound, text, cached and thinking tokens at their own price', () => {
    near(
      costInDollars({
        total_input_tokens: 3000,
        input_tokens_by_modality: [
          { modality: 'audio', tokens: 2000 },
          { modality: 'TEXT', tokens: 1000 },
        ],
        cached_tokens_by_modality: [{ modality: 'audio', tokens: 1000 }],
        total_output_tokens: 500,
        output_tokens_by_modality: [{ modality: 'audio', tokens: 500 }],
        total_thought_tokens: 100,
      }),
      (1000 * 3 + 1000 * 0.15 + 1000 * 0.75 + 500 * 12 + 100 * 4.5) / 1e6
    );
  });

  test('takes the dearest price when Google does not say what the tokens are', () => {
    near(costInDollars({ total_input_tokens: 1000, total_output_tokens: 1000 }), 0.015);
    near(costInDollars({}), 0);
  });
});
