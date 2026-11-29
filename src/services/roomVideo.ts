/**
 * Room video: debaters' cameras to everyone allowed to watch (other debaters, organizers, judges, spectators).
 * WebRTC, one ONE-WAY RTCPeerConnection per (publisher → viewer) pair; the hub only relays the signals
 * (hub method RoomVideoSignal: request / offer / answer / ice / hangup).
 *
 * 1. After JoinRoom every user sends "request" to each other debater. NOT_PARTICIPANT = not in the room yet:
 *    asked again on their UserJoinedRoom.
 * 2. A debater receiving "request" from X opens a sending connection (camera + mic) and sends X an "offer".
 * 3. X answers; both sides trade "ice".
 * 4. UserLeftRoom / "hangup" / leaving the page closes the connections of that user.
 *
 * Between two debaters there are two connections (A→B and B→A): an "ice" payload carries `publisherId`
 * so the receiver knows which one it belongs to.
 */
import type { RoomVideoSignalEvent, RoomVideoSignalResult, RoomVideoSignalType } from "./debateHub";

export type RoomVideoPeerState = "connecting" | "connected" | "failed" | "closed";

export const peerKey = (publisherId: number, viewerId: number) => `${publisherId}->${viewerId}`;

export interface RoomVideoOptions {
  sessionId: number;
  myUserId: number;
  /** Only debaters publish a camera; everyone else only watches. */
  isDebater: boolean;
  /** Debaters of the room (not AI); me included or not. */
  debaterIds: number[];
  getIceServers: () => Promise<RTCIceServer[]>;
  send: (toUserId: number, type: RoomVideoSignalType, payload: string) => Promise<RoomVideoSignalResult>;
  /** A publisher's stream arrived (or left: null). */
  onRemoteStream: (publisherId: number, stream: MediaStream | null) => void;
  onPeerState?: (publisherId: number, state: RoomVideoPeerState) => void;
  createPeerConnection?: (config: RTCConfiguration) => RTCPeerConnection;
  /** Ask a publisher again this long after a lost connection. */
  retryMs?: number;
  maxRetries?: number;
}

interface Peer {
  pc: RTCPeerConnection;
  publisherId: number;
  viewerId: number;
  pendingIce: RTCIceCandidateInit[];
  /** Sending side: the cloned tracks (camera/mic switches act on these, never on the shared stream). */
  clones: MediaStreamTrack[];
  /** Sending side: the camera sender and its track (camera off = no track, so the viewer's track goes muted). */
  videoSender?: RTCRtpSender;
  videoTrack?: MediaStreamTrack;
}

export class RoomVideoMesh {
  private peers = new Map<string, Peer>();
  private localStream: MediaStream | null = null;
  /** Viewers who asked before my camera was ready. */
  private waitingViewers = new Set<number>();
  /** Debaters not in the room yet (NOT_PARTICIPANT): asked again when they join. */
  private notJoined = new Set<number>();
  private retries = new Map<number, number>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private iceServers: Promise<RTCIceServer[]> | null = null;
  private cameraOn = true;
  private micOn = true;
  private stopped = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly opts: RoomVideoOptions) {}

  get peerKeys(): string[] {
    return [...this.peers.keys()];
  }

  /** Ask every other debater for their camera. */
  start(): void {
    for (const id of this.otherDebaters()) void this.request(id);
  }

  updateDebaters(ids: number[]): void {
    const before = new Set(this.otherDebaters());
    this.opts.debaterIds = ids;
    for (const id of this.otherDebaters()) if (!before.has(id)) void this.request(id);
  }

  /** My camera stream (shared room stream); viewers who asked early are served now. */
  setLocalStream(stream: MediaStream | null): void {
    this.localStream = stream;
    if (!stream || !this.opts.isDebater) return;
    const waiting = [...this.waitingViewers];
    this.waitingViewers.clear();
    for (const viewer of waiting) this.enqueue(() => this.publishTo(viewer));
  }

  setCameraEnabled(on: boolean): void {
    this.cameraOn = on;
    this.forEachClone((t) => t.kind === "video" && (t.enabled = on));
    // A disabled track still sends black frames: take the track off the sender so the viewer shows "Camera đang tắt"
    for (const p of this.peers.values()) {
      if (p.videoSender && p.videoTrack) void p.videoSender.replaceTrack(on ? p.videoTrack : null).catch(() => {});
    }
  }

  setMicEnabled(on: boolean): void {
    this.micOn = on;
    this.forEachClone((t) => t.kind === "audio" && (t.enabled = on));
  }

  onUserJoined(userId: number): void {
    const id = Number(userId);
    if (id === this.opts.myUserId || this.stopped) return;
    if (this.notJoined.has(id) || this.otherDebaters().includes(id)) {
      this.notJoined.delete(id);
      this.retries.delete(id);
      void this.request(id);
    }
  }

  /** A failed tile's "retry": drop what I receive from this debater and ask for their camera again. */
  retry(publisherId: number): void {
    const id = Number(publisherId);
    if (this.stopped || id === this.opts.myUserId) return;
    const key = peerKey(id, this.opts.myUserId);
    if (this.peers.has(key)) this.close(key);
    this.notJoined.delete(id);
    this.retries.delete(id);
    void this.request(id);
  }

  onUserLeft(userId: number): void {
    this.closeWith(Number(userId), false);
  }

  handleSignal(e: RoomVideoSignalEvent): void {
    if (this.stopped || Number(e.sessionId) !== this.opts.sessionId) return;
    const from = Number(e.fromUserId);
    if (from === this.opts.myUserId) return;
    if (e.type === "hangup") {
      this.closeWith(from, false);
      return;
    }
    this.enqueue(() => this.process(from, e));
  }

  /** Leaving: tell everyone, close everything. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    const others = new Set<number>();
    for (const p of this.peers.values()) others.add(p.publisherId === this.opts.myUserId ? p.viewerId : p.publisherId);
    for (const id of others) void this.send(id, "hangup", "{}");
    for (const key of [...this.peers.keys()]) this.close(key);
  }

  // ------------------------------------------------------------------ internals

  /** Never throws: a failed send answers SEND_FAILED (retried where it matters). */
  private async send(to: number, type: RoomVideoSignalType, payload: string): Promise<RoomVideoSignalResult> {
    try {
      return (await this.opts.send(to, type, payload)) ?? { ok: true, code: null };
    } catch {
      return { ok: false, code: "SEND_FAILED" };
    }
  }

  private otherDebaters(): number[] {
    return [...new Set(this.opts.debaterIds.map(Number))].filter((id) => id !== this.opts.myUserId);
  }

  private enqueue(task: () => Promise<void>): void {
    this.queue = this.queue.then(task).catch((err) => console.warn("Room video: could not handle a signal", err));
  }

  private ice(): Promise<RTCIceServer[]> {
    if (!this.iceServers) {
      this.iceServers = this.opts.getIceServers().catch(() => {
        this.iceServers = null;
        return [];
      });
    }
    return this.iceServers;
  }

  private async request(publisherId: number): Promise<void> {
    if (this.stopped) return;
    const res = await this.send(publisherId, "request", "{}");
    if (this.stopped || res.ok) return;
    if (res.code === "NOT_PARTICIPANT") {
      this.notJoined.add(publisherId);
      return;
    }
    // The hub was busy or down: try again a little later
    this.scheduleRetry(publisherId);
  }

  private scheduleRetry(publisherId: number): void {
    const used = this.retries.get(publisherId) ?? 0;
    if (this.stopped || used >= (this.opts.maxRetries ?? 3)) return;
    this.retries.set(publisherId, used + 1);
    const t = setTimeout(() => {
      this.timers.delete(t);
      void this.request(publisherId);
    }, this.opts.retryMs ?? 3000);
    this.timers.add(t);
  }

  private async process(from: number, e: RoomVideoSignalEvent): Promise<void> {
    const me = this.opts.myUserId;
    switch (e.type) {
      case "request":
        if (!this.opts.isDebater) return; // only debaters publish
        if (!this.localStream) {
          this.waitingViewers.add(from);
          return;
        }
        await this.publishTo(from);
        return;
      case "offer": {
        const key = peerKey(from, me);
        this.close(key);
        const peer = await this.createPeer(from, me);
        await peer.pc.setRemoteDescription(JSON.parse(e.payload));
        await this.flushIce(peer);
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        await this.send(from, "answer", JSON.stringify(peer.pc.localDescription ?? answer));
        return;
      }
      case "answer": {
        const peer = this.peers.get(peerKey(me, from));
        if (!peer) return;
        await peer.pc.setRemoteDescription(JSON.parse(e.payload));
        await this.flushIce(peer);
        return;
      }
      case "ice": {
        const data = JSON.parse(e.payload) as RTCIceCandidateInit & { publisherId?: number };
        const { publisherId, ...candidate } = data;
        const peer =
          publisherId != null
            ? this.peers.get(Number(publisherId) === me ? peerKey(me, from) : peerKey(from, me))
            : this.peers.get(peerKey(from, me)) ?? this.peers.get(peerKey(me, from));
        if (!peer) return;
        if (!peer.pc.remoteDescription) peer.pendingIce.push(candidate);
        else await peer.pc.addIceCandidate(candidate);
        return;
      }
    }
  }

  private async flushIce(peer: Peer): Promise<void> {
    const pending = peer.pendingIce.splice(0);
    for (const c of pending) await peer.pc.addIceCandidate(c);
  }

  /** Sending side: my camera + mic (clones) to one viewer. */
  private async publishTo(viewerId: number): Promise<void> {
    if (this.stopped || !this.localStream) return;
    const key = peerKey(this.opts.myUserId, viewerId);
    this.close(key);
    const peer = await this.createPeer(this.opts.myUserId, viewerId);
    for (const track of this.localStream.getTracks()) {
      const clone = track.clone();
      clone.enabled = track.kind === "video" ? this.cameraOn : this.micOn;
      peer.clones.push(clone);
      const sender = peer.pc.addTrack(clone, this.localStream);
      if (track.kind === "video") {
        peer.videoSender = sender;
        peer.videoTrack = clone;
        if (!this.cameraOn && sender?.replaceTrack) await sender.replaceTrack(null).catch(() => {});
      }
    }
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    await this.send(viewerId, "offer", JSON.stringify(peer.pc.localDescription ?? offer));
  }

  private async createPeer(publisherId: number, viewerId: number): Promise<Peer> {
    const config: RTCConfiguration = { iceServers: await this.ice() };
    const pc = this.opts.createPeerConnection ? this.opts.createPeerConnection(config) : new RTCPeerConnection(config);
    const peer: Peer = { pc, publisherId, viewerId, pendingIce: [], clones: [] };
    const key = peerKey(publisherId, viewerId);
    this.peers.set(key, peer);
    const other = publisherId === this.opts.myUserId ? viewerId : publisherId;
    const receiving = viewerId === this.opts.myUserId;

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const json = typeof event.candidate.toJSON === "function" ? event.candidate.toJSON() : event.candidate;
      void this.send(other, "ice", JSON.stringify({ ...json, publisherId }));
    };
    if (receiving) {
      pc.ontrack = (event) => {
        const stream = event.streams?.[0] ?? (typeof MediaStream !== "undefined" ? new MediaStream([event.track]) : null);
        if (stream && this.peers.get(key) === peer) this.opts.onRemoteStream(publisherId, stream);
      };
      this.opts.onPeerState?.(publisherId, "connecting");
    }
    pc.onconnectionstatechange = () => {
      if (this.peers.get(key) !== peer) return;
      const state = pc.connectionState;
      if (state === "connected") {
        if (receiving) {
          this.retries.delete(publisherId);
          this.opts.onPeerState?.(publisherId, "connected");
        }
      } else if (state === "failed" || state === "disconnected") {
        if (!receiving) return; // the viewer asks again
        this.close(key);
        this.opts.onPeerState?.(publisherId, "failed");
        this.scheduleRetry(publisherId);
      }
    };
    return peer;
  }

  private forEachClone(fn: (t: MediaStreamTrack) => void): void {
    for (const p of this.peers.values()) p.clones.forEach(fn);
  }

  /** Close every connection with this user (both directions). */
  private closeWith(userId: number, notify: boolean): void {
    const me = this.opts.myUserId;
    for (const key of [peerKey(me, userId), peerKey(userId, me)]) {
      if (this.peers.has(key)) {
        this.close(key);
        if (notify) void this.send(userId, "hangup", "{}");
      }
    }
    this.waitingViewers.delete(userId);
  }

  private close(key: string): void {
    const peer = this.peers.get(key);
    if (!peer) return;
    this.peers.delete(key);
    peer.clones.forEach((t) => t.stop());
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.onconnectionstatechange = null;
    try {
      peer.pc.close();
    } catch {
      // already closed
    }
    if (peer.viewerId === this.opts.myUserId) {
      this.opts.onRemoteStream(peer.publisherId, null);
      this.opts.onPeerState?.(peer.publisherId, "closed");
    }
  }
}
