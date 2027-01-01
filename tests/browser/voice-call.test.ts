/** An admin and a pet owner talk to the AI. Another page plays Google, over a real call between the two. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, fillLogin, openPage, type Person } from './app.ts';

const ADMIN: Person = { roles: [['admin', 'verified']] };

/** Answers the offer, sends a tone as its voice, and keeps what the browser sends back. */
async function answerCall([offer, question]: [string, string]): Promise<string> {
  const peer = new RTCPeerConnection();
  const sound = new AudioContext();
  const tone = sound.createOscillator();
  const voice = sound.createMediaStreamDestination();
  tone.connect(voice);
  tone.start();
  const received: string[] = [];
  Object.assign(window, { received, peer });
  peer.ondatachannel = ({ channel }) => {
    channel.onmessage = ({ data }) => received.push(data);
    const send = (event: object) => channel.send(JSON.stringify(event));
    const say = (id: string, source: string, text: string) => {
      send({ event_type: 'output.transcript.start', transcript_id: id, source });
      send({ event_type: 'output.transcript.delta', transcript_id: id, transcription_type: 'interim', text: 'half' });
      send({ event_type: 'output.transcript.delta', transcript_id: id, transcription_type: 'final', text });
    };
    channel.onopen = () => {
      say('1', 'user', question);
      say('2', 'model', 'Kitten food and clean water.');
      say('3', 'model', 'Give 5 mg of the tablet.');
      send({ event_type: 'usage_update', usage: { total_input_tokens: 1000, total_output_tokens: 1000 } });
    };
  };
  await peer.setRemoteDescription({ type: 'offer', sdp: offer });
  for (const track of voice.stream.getTracks()) peer.addTrack(track, voice.stream);
  await peer.setLocalDescription(await peer.createAnswer());
  await new Promise<void>((resolve) => {
    if (peer.iceGatheringState === 'complete') resolve();
    peer.onicegatheringstatechange = () => peer.iceGatheringState === 'complete' && resolve();
  });
  return peer.localDescription!.sdp;
}

describe('Voice calls with the AI', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({
      channel: 'chrome',
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
        // Both sides are on this computer, where the made-up .local names may not resolve
        '--disable-features=WebRtcHideLocalIpsWithMdns',
      ],
    });
  });
  after(() => browser?.close());

  async function signIn(person: Person, home: string): Promise<Page> {
    const page = await openPage(browser, '/en/login', person, 360);
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/${home}`);
    return page;
  }

  async function openTrial(person: Person, home: string): Promise<Page> {
    const page = await signIn(person, home);
    await page.goto('/en/admin/voice-trial');
    return page;
  }

  /** The assistant page of a pet owner. */
  async function openAssistant(canCall: boolean, canSave = true): Promise<Page> {
    const page = await signIn({}, 'dashboard/consumer');
    await page.route('**/api/assistant', (route) => route.fulfill({ json: { ready: true, canCall, canSave } }));
    await page.goto('/en/assistant');
    // Shown once the switches are known
    await page.getByText('answered by an outside AI service').waitFor();
    return page;
  }

  test('an admin calls, reads what was said, sees the cost and ends the call', async () => {
    const page = await openTrial(ADMIN, 'admin');
    const google = await page.context().newPage();
    await google.goto('/robots.txt');
    await page.route('**/api/admin/voice-trial', async (route) => {
      const { offer } = route.request().postDataJSON() as { offer: string };
      await route.fulfill({
        json: { answer: await google.evaluate(answerCall, [offer, 'What can I feed a kitten?']) },
      });
    });

    await page.getByRole('button', { name: 'Start call' }).click();
    await page.getByText('On the call. Speak now.').waitFor();
    await page.getByText('What can I feed a kitten?').waitFor();
    await page.getByText('Kitten food and clean water.').waitFor();
    await page.getByText('৳1.83').waitFor();
    assert.equal(await page.getByText('half').count(), 0);
    // Only the answer with a dose is marked
    assert.equal(await page.getByText('Our chat would have removed part of this answer.').count(), 1);
    // The AI's voice really arrives
    await page.waitForFunction(() => (document.querySelector('audio')?.currentTime ?? 0) > 0.3);

    const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(width <= 0, 'no sideways scroll on a phone');

    await page.getByRole('button', { name: 'Mute' }).click();
    await page.getByRole('button', { name: 'Unmute' }).waitFor();
    await page.getByRole('button', { name: 'End call' }).click();
    await page.getByText('Call ended').waitFor();
    await google.waitForFunction(() =>
      (window as unknown as { received: string[] }).received.some((text) => text.includes('interaction.complete'))
    );
  });

  test('a failed call says why and can be tried again', async () => {
    const page = await openTrial(ADMIN, 'admin');
    await page.route('**/api/admin/voice-trial', (route) =>
      route.fulfill({ status: 502, json: { reason: 'create: 503 UNAVAILABLE' } })
    );
    await page.getByRole('button', { name: 'Start call' }).click();
    await page.getByText('create: 503 UNAVAILABLE').waitFor();
    await page.getByRole('button', { name: 'Call again' }).waitFor();
  });

  test('a pet owner cannot open it, and the server refuses a visitor', async () => {
    const page = await openTrial({}, 'dashboard/consumer');
    await page.locator('h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.getByRole('button', { name: 'Start call' }).count(), 0);
    for (const path of ['admin/voice-trial', 'assistant/call', 'assistant/call/line', 'assistant/listen']) {
      const response = await fetch(`${BASE_URL}/api/${path}`, { method: 'POST', body: '{}' });
      assert.equal(response.status, 401, path);
    }
  });

  test('a pet owner calls, is warned of an emergency, and finds the talk in the chat', async () => {
    const page = await openAssistant(true);
    const google = await page.context().newPage();
    await google.goto('/robots.txt');
    // Second in the line, then it is this person's turn
    const places = [2, 0];
    let hasLeft = false;
    await page.route('**/api/assistant/call/line', (route) => {
      if (route.request().method() === 'DELETE') hasLeft = true;
      return route.fulfill({ json: { place: places.shift() ?? 0 } });
    });
    let sent: { locale?: string; pet?: unknown } = {};
    await page.route('**/api/assistant/call', async (route) => {
      const body = route.request().postDataJSON() as { offer: string };
      sent = body;
      await route.fulfill({
        json: { answer: await google.evaluate(answerCall, [body.offer, 'My dog is having a seizure']) },
      });
    });

    await page.getByRole('button', { name: 'Talk to the AI' }).click();
    await page.getByText('Google, which may use it to improve its products.').waitFor();
    assert.equal(await page.locator('#ai-question').isVisible(), false);
    await page.getByRole('button', { name: 'Start call' }).click();
    await page.getByText('Your number in the line: 2').waitFor();
    await page.getByRole('button', { name: 'Leave the line' }).waitFor();
    assert.deepEqual(sent, {}, 'no call before the turn');
    await page.getByText('On the call. Speak now.').waitFor();
    const panel = page.getByRole('region', { name: 'Voice call with the AI' });
    await panel.getByRole('link', { name: 'Find Nearby Clinics' }).waitFor();
    await panel.getByText('The AI said something unsafe about medicine.').waitFor();
    assert.equal(await panel.getByText('5 mg').count(), 0);
    // The owner did not share a pet
    assert.deepEqual([sent.locale, sent.pet], ['en', null]);
    const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(width <= 0, 'no sideways scroll on a small phone');

    await page.getByRole('button', { name: 'End call' }).click();
    await page.getByText('Call ended').waitFor();
    assert.ok(hasLeft, 'the place goes to the next person');
    await page.getByRole('button', { name: 'Back to chat' }).click();
    const chat = page.getByRole('log');
    await chat.getByText('My dog is having a seizure').first().waitFor();
    await chat.getByText('Kitten food and clean water.').waitFor();
    assert.equal(await chat.getByText('5 mg').count(), 0);
  });

  test("a pet owner hears that the day's calls are used up", async () => {
    const page = await openAssistant(true);
    await page.route('**/api/assistant/call/line', (route) => route.fulfill({ status: 429, json: {} }));
    await page.getByRole('button', { name: 'Talk to the AI' }).click();
    await page.getByRole('button', { name: 'Start call' }).click();
    await page.getByText("Today's calls are used up.").waitFor();
  });

  test('a past chat is kept, opened again and deleted', async () => {
    const page = await openAssistant(false);
    const stored: Array<{ role: string; content: string }> = [];
    let isDeleted = false;
    await page.route('**/rest/v1/ai_messages*', (route) => {
      if (route.request().method() === 'POST') {
        stored.push(...route.request().postDataJSON());
        return route.fulfill({ status: 201, body: '' });
      }
      const row = { conversation_id: 'c1', is_voice: false, emergency_flag: false, created_at: '2026-12-31T10:00:00Z' };
      return route.fulfill({
        json: [
          { ...row, id: 'm2', role: 'assistant', content: 'Boiled rice is fine.' },
          { ...row, id: 'm1', role: 'user', content: 'Can my dog eat rice?' },
        ],
      });
    });
    await page.route('**/rest/v1/ai_conversations*', (route) => {
      const method = route.request().method();
      if (method === 'POST') return route.fulfill({ status: 201, json: { id: 'c2' } });
      if (method === 'DELETE') {
        isDeleted = true;
        return route.fulfill({ json: [{ id: 'c1' }] });
      }
      return route.fulfill({
        json: [{ id: 'c1', created_at: '2026-12-31T10:00:00Z', ai_messages: [{ content: 'Can my dog eat rice?' }] }],
      });
    });
    await page.route('**/api/assistant', (route) =>
      route.fulfill({
        json: { reply: 'Kitten food.', assessment: null, emergency: false, showClinics: false, links: [] },
      })
    );

    await page.locator('#ai-question').fill('What can a kitten eat?');
    await page.keyboard.press('Enter');
    await page.getByText('Kitten food.').waitFor();
    await page.waitForTimeout(300);
    assert.deepEqual(stored.map((m) => [m.role, m.content]), [
      ['user', 'What can a kitten eat?'],
      ['assistant', 'Kitten food.'],
    ]);

    await page.getByRole('button', { name: 'Past chats' }).click();
    await page.getByRole('button', { name: /^Can my dog eat rice/ }).click();
    const chat = page.getByRole('log');
    await chat.getByText('Boiled rice is fine.').waitFor();
    assert.equal(await chat.getByText('Kitten food.').count(), 0);
    assert.equal(stored.length, 2, 'an opened chat is not stored again');
    const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(width <= 0, 'no sideways scroll on a small phone');

    await page.getByRole('button', { name: 'Past chats' }).click();
    await page.getByRole('button', { name: /^Delete chat/ }).click();
    assert.equal(isDeleted, false, 'asked first');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByText('No chats are saved yet.').waitFor();
    assert.ok(isDeleted);
  });

  test('no chat is stored while saving is paused', async () => {
    const page = await openAssistant(false, false);
    let isStored = false;
    await page.route(/rest\/v1\/ai_(conversations|messages)/, (route) => {
      if (route.request().method() === 'POST') isStored = true;
      return route.fulfill({ json: [] });
    });
    await page.route('**/api/assistant', (route) =>
      route.fulfill({
        json: { reply: 'Kitten food.', assessment: null, emergency: false, showClinics: false, links: [] },
      })
    );
    await page.locator('#ai-question').fill('What can a kitten eat?');
    await page.keyboard.press('Enter');
    await page.getByText('Kitten food.').waitFor();
    await page.waitForTimeout(300);
    assert.equal(isStored, false);
    await page.getByRole('button', { name: 'Past chats' }).click();
    await page.getByText('New chats are not being saved for now.').waitFor();
    assert.equal(await page.getByText('Only you can see them').count(), 0);
  });

  test('there is no call button while calls are switched off', async () => {
    const page = await openAssistant(false);
    assert.equal(await page.getByRole('button', { name: 'Talk to the AI' }).count(), 0);
  });
});
