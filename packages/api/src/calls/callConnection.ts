import type { TypedSupabaseClient } from '../client';
import { touchCall } from './room.ts';

export type LinkState = 'waiting' | 'connecting' | 'connected' | 'reconnecting' | 'blocked';

export interface PeerMedia {
  mic: boolean;
  camera: boolean;
}

type Role = 'owner' | 'vet';

type SignalBody =
  | { type: 'hello' }
  | { type: 'description'; description: RTCSessionDescriptionInit }
  | { type: 'candidate'; candidate: RTCIceCandidateInit }
  | { type: 'media'; media: PeerMedia }
  | { type: 'bye'; finished: boolean };

type Signal = SignalBody & { from: string; role: Role; to?: string };

/** What a browser has built in and the phone app takes from a library. */
export interface CallPlatform {
  createPeer: (config: RTCConfiguration) => RTCPeerConnection;
  createId: () => string;
}

export interface CallConnectionOptions {
  platform: CallPlatform;
  client: TypedSupabaseClient;
  sessionId: string;
  role: Role;
  stream: MediaStream;
  media: PeerMedia;
  iceServers: RTCIceServer[];
  onLink: (state: LinkState) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onPeerMedia: (media: PeerMedia) => void;
  /** The vet finished the consultation. */
  onFinished: () => void;
  /** This person opened the call again somewhere else. */
  onReplaced: () => void;
  /** The room could not be entered at all. */
  onError: () => void;
}

const EVENT = 'signal';
/** Retries before telling people that a network is probably blocking the call. */
const MAX_FAILURES = 2;
/** Some browsers never report a failure when no address of the other side can be reached. */
const CONNECT_TIMEOUT_MS = 20_000;
/** The database counts someone as gone after 90 seconds of silence. */
const PRESENCE_MS = 30_000;

/**
 * One side of a two-person WebRTC call.
 *
 * The two devices find each other on a private Realtime channel, which the database opens
 * only to them. Whoever is already in the room answers a newcomer's "hello" with an offer.
 * If both offer at once, the pet owner's side gives way ("perfect negotiation").
 */
export class CallConnection {
  private readonly options: CallConnectionOptions;
  private id: string;
  private peerId: string | null = null;
  private pc: RTCPeerConnection | null = null;
  private channel: ReturnType<TypedSupabaseClient['channel']> | null = null;
  private media: PeerMedia;
  private makingOffer = false;
  private ignoreOffer = false;
  /** True until the other side's first offer is answered. */
  private answering = false;
  private failures = 0;
  private wasConnected = false;
  private connectTimer: ReturnType<typeof setTimeout> | undefined;
  private presenceTimer: ReturnType<typeof setInterval> | undefined;
  private entered = false;
  private closed = false;
  /** Messages are handled one at a time, so a candidate never overtakes its offer. */
  private queue: Promise<void> = Promise.resolve();

  constructor(options: CallConnectionOptions) {
    this.options = options;
    this.id = options.platform.createId();
    this.media = options.media;
  }

  async start() {
    const { client, sessionId } = this.options;
    await client.realtime.setAuth();
    if (this.closed) return;
    this.presenceTimer = setInterval(() => this.reportPresence(), PRESENCE_MS);

    this.channel = client
      .channel(`call:${sessionId}`, { config: { private: true, broadcast: { self: false } } })
      .on('broadcast', { event: EVENT }, ({ payload }) => {
        this.queue = this.queue
          .then(() => this.receive(payload as Signal))
          .catch((err) => console.error('[call] message', err));
      })
      .subscribe((status) => {
        if (this.closed) return;
        if (status === 'SUBSCRIBED') this.enter();
        else if (status !== 'CLOSED' && !this.entered) this.options.onError();
      });
  }

  /** Runs on the first entry and again after our own line to the server was lost. */
  private enter() {
    this.entered = true;
    if (this.pc?.connectionState !== 'connected') this.lookForPeer();
  }

  /** For an app that was in the background: starts over if the line was lost meanwhile. */
  refresh() {
    if (this.closed) return;
    this.reportPresence();
    if (!this.entered || !this.pc) return;
    if (!['connected', 'connecting', 'new'].includes(this.pc.connectionState)) this.lookForPeer();
  }

  /** Lets the database know who is in the room, so the other person is told when nobody else is. */
  private reportPresence() {
    touchCall(this.options.client, this.options.sessionId).catch(() => {
      // Offline for a moment; the next one follows soon
    });
  }

  /** Starts over with a new name, so whoever is in the room treats us as a newcomer. */
  private lookForPeer() {
    this.dropPeer();
    this.id = this.options.platform.createId();
    this.showLink('waiting');
    this.send({ type: 'hello' });
  }

  private retry() {
    this.countFailure();
    this.lookForPeer();
  }

  /** Someone who was connected has probably left; two people who never were may be blocked. */
  private countFailure() {
    if (this.pc && !this.wasConnected) this.failures += 1;
  }

  /** After repeated failures the advice stays on screen while it keeps trying. */
  private showLink(state: 'waiting' | 'connecting') {
    this.options.onLink(this.failures >= MAX_FAILURES ? 'blocked' : state);
  }

  private send(body: SignalBody, to = this.peerId) {
    const message = { ...body, from: this.id, role: this.options.role, ...(to ? { to } : {}) };
    void this.channel?.send({ type: 'broadcast', event: EVENT, payload: message });
  }

  private async receive(message: Signal) {
    if (this.closed || message.from === this.id) return;
    if (message.to && message.to !== this.id) return;

    if (message.role === this.options.role) {
      if (message.type === 'hello') {
        this.stop();
        this.options.onReplaced();
      }
      return;
    }

    if (message.type === 'hello') {
      // They start over: for us too, the attempt before this one did not work
      this.countFailure();
      this.meet(message.from);
      return;
    }
    if (message.from !== this.peerId) {
      // The other side heard our hello and calls us
      if (message.type !== 'description' || message.description.type !== 'offer') return;
      this.meet(message.from);
      this.answering = true;
    }

    if (message.type === 'description') await this.receiveDescription(message.description);
    else if (message.type === 'candidate') await this.receiveCandidate(message.candidate);
    else if (message.type === 'media') this.options.onPeerMedia(message.media);
    else if (message.finished) {
      this.stop();
      this.options.onFinished();
    } else {
      this.dropPeer();
      this.failures = 0;
      this.showLink('waiting');
    }
  }

  private meet(peerId: string) {
    this.dropPeer();
    this.peerId = peerId;
    this.showLink('connecting');

    const pc = this.options.platform.createPeer({ iceServers: this.options.iceServers });
    this.pc = pc;
    this.wasConnected = false;
    this.connectTimer = setTimeout(() => {
      if (pc === this.pc) this.retry();
    }, CONNECT_TIMEOUT_MS);
    this.options.stream.getTracks().forEach((track) => pc.addTrack(track, this.options.stream));

    pc.ontrack = ({ streams }) => this.options.onRemoteStream(streams[0] ?? null);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && pc === this.pc) {
        this.send({ type: 'candidate', candidate: candidate.toJSON() });
      }
    };
    pc.onnegotiationneeded = async () => {
      // Browsers wait for the answer themselves; the library in the phone app does not
      if (this.answering) return;
      try {
        this.makingOffer = true;
        await pc.setLocalDescription();
        if (pc === this.pc) this.sendDescription(pc);
      } catch (err) {
        console.error('[call] offer', err);
      } finally {
        this.makingOffer = false;
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (pc.connectionState === 'connected') {
        clearTimeout(this.connectTimer);
        this.wasConnected = true;
        this.failures = 0;
        this.options.onLink('connected');
      } else if (pc.connectionState === 'disconnected') {
        this.options.onLink('reconnecting');
      } else if (pc.connectionState === 'failed') {
        this.retry();
      }
    };
    this.send({ type: 'media', media: this.media });
  }

  private sendDescription(pc: RTCPeerConnection) {
    if (pc.localDescription) {
      this.send({ type: 'description', description: pc.localDescription.toJSON() });
    }
  }

  private async receiveDescription(description: RTCSessionDescriptionInit) {
    const pc = this.pc;
    if (!pc) return;
    const collision =
      description.type === 'offer' && (this.makingOffer || pc.signalingState !== 'stable');
    this.ignoreOffer = collision && this.options.role === 'vet';
    if (this.ignoreOffer) return;

    await pc.setRemoteDescription(description);
    if (description.type === 'offer') {
      await pc.setLocalDescription();
      if (pc === this.pc) {
        this.answering = false;
        this.sendDescription(pc);
      }
    }
    // Sent again because the first one may have arrived before the other side knew us
    this.send({ type: 'media', media: this.media });
  }

  private async receiveCandidate(candidate: RTCIceCandidateInit) {
    try {
      await this.pc?.addIceCandidate(candidate);
    } catch (err) {
      if (!this.ignoreOffer) throw err;
    }
  }

  /** Tells the other side what we have switched on. */
  setMedia(media: PeerMedia) {
    this.media = media;
    if (this.peerId) this.send({ type: 'media', media });
  }

  async replaceVideo(track: MediaStreamTrack) {
    const sender = this.pc?.getSenders().find((s) => s.track?.kind === 'video');
    await sender?.replaceTrack(track);
  }

  private dropPeer() {
    const pc = this.pc;
    clearTimeout(this.connectTimer);
    this.pc = null;
    this.peerId = null;
    this.makingOffer = false;
    this.ignoreOffer = false;
    this.answering = false;
    pc?.close();
    this.options.onRemoteStream(null);
  }

  stop(goodbye?: { finished: boolean }) {
    if (this.closed) return;
    if (goodbye && this.peerId) this.send({ type: 'bye', finished: goodbye.finished });
    this.closed = true;
    clearInterval(this.presenceTimer);
    this.dropPeer();
    if (this.channel) void this.options.client.removeChannel(this.channel);
    this.channel = null;
  }
}
