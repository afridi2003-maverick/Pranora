/**
 * The connection class that the website and the phone app share. The WebRTC library in the app
 * reports "negotiationneeded" while the other side's offer is still being read, which browsers
 * never do. These fake peers behave like that library.
 */
import test from 'node:test';
import assert from 'node:assert';
import { CallConnection } from '../../packages/api/src/calls/callConnection.ts';

class FakePeer {
  static made: FakePeer[] = [];
  signalingState = 'stable';
  connectionState = 'new';
  localDescription: any = null;
  offers = 0;
  tracks: unknown[] = [];
  onnegotiationneeded: (() => unknown) | null = null;
  ontrack: unknown = null;
  onicecandidate: unknown = null;
  onconnectionstatechange: (() => void) | null = null;

  constructor() {
    FakePeer.made.push(this);
  }
  addTrack(track: unknown) {
    this.tracks.push(track);
    if (this.tracks.length === 1) queueMicrotask(() => this.onnegotiationneeded?.());
  }
  async setLocalDescription() {
    const type = this.signalingState === 'have-remote-offer' ? 'answer' : 'offer';
    if (type === 'offer') this.offers += 1;
    this.signalingState = type === 'offer' ? 'have-local-offer' : 'stable';
    this.localDescription = { type, toJSON: () => ({ type, sdp: type }) };
  }
  async setRemoteDescription(description: { type: string }) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    this.signalingState = description.type === 'offer' ? 'have-remote-offer' : 'stable';
  }
  close() {
    this.connectionState = 'closed';
  }
  getSenders() {
    return [];
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

/** Both sides on one pretend Realtime channel. */
function createRoom() {
  FakePeer.made = [];
  const listeners: { from: object; hear: (message: { payload: any }) => void }[] = [];
  const sent: any[] = [];
  let nextId = 0;

  const enter = async (role: 'owner' | 'vet') => {
    const links: string[] = [];
    const channel: any = {
      on: (_type: string, _filter: unknown, hear: any) => {
        listeners.push({ from: channel, hear });
        return channel;
      },
      subscribe: (onStatus: (status: string) => void) => {
        queueMicrotask(() => onStatus('SUBSCRIBED'));
        return channel;
      },
      send: async ({ payload }: { payload: any }) => {
        sent.push(payload);
        for (const other of listeners) if (other.from !== channel) other.hear({ payload });
      },
    };
    const client: any = {
      realtime: { setAuth: async () => undefined },
      channel: () => channel,
      removeChannel: async () => {
        listeners.splice(0, listeners.length, ...listeners.filter((l) => l.from !== channel));
      },
    };
    const track = { kind: 'audio' };
    const call = new CallConnection({
      platform: {
        createPeer: () => new FakePeer() as unknown as RTCPeerConnection,
        createId: () => `${role}-${++nextId}`,
      },
      client,
      sessionId: 'room',
      role,
      stream: { getTracks: () => [track] } as unknown as MediaStream,
      media: { mic: true, camera: false },
      iceServers: [],
      onLink: (state) => links.push(state),
      onRemoteStream: () => undefined,
      onPeerMedia: () => undefined,
      onFinished: () => links.push('finished'),
      onReplaced: () => links.push('replaced'),
      onError: () => links.push('error'),
    });
    await call.start();
    await settle();
    return { call, links };
  };
  return { enter, sent };
}

const descriptions = (sent: any[]) =>
  sent.filter((m) => m.type === 'description').map((m) => `${m.role}:${m.description.type}`);

test('Call: the person who arrives answers the offer and does not make a second one', async () => {
  const { enter, sent } = createRoom();
  const owner = await enter('owner');
  const vet = await enter('vet');

  assert.deepStrictEqual(descriptions(sent), ['owner:offer', 'vet:answer']);
  assert.ok(FakePeer.made.every((peer) => peer.signalingState === 'stable'));
  owner.call.stop();
  vet.call.stop();
});

test('Call: coming back to the app looks for the other person only when the line was lost', async () => {
  const { enter, sent } = createRoom();
  const owner = await enter('owner');
  const vet = await enter('vet');
  const hellos = () => sent.filter((m) => m.type === 'hello').length;
  const before = hellos();

  const ownerPeer = FakePeer.made[0]!;
  ownerPeer.connectionState = 'connected';
  owner.call.refresh();
  assert.strictEqual(hellos(), before);

  ownerPeer.connectionState = 'disconnected';
  owner.call.refresh();
  await settle();
  assert.strictEqual(hellos(), before + 1);
  assert.deepStrictEqual(descriptions(sent).slice(-2), ['vet:offer', 'owner:answer']);

  owner.call.stop({ finished: false });
  owner.call.refresh();
  assert.strictEqual(hellos(), before + 1);
  vet.call.stop();
});
