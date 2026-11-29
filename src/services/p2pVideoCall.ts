/**
 * Live WebRTC video + audio peer connection between two human participants in a P2P debate room.
 * Uses Perfect Negotiation (the peer with the larger userId is polite) and relays signals via DebateHub.RoomVideoSignal.
 */
import type { TeamCallSignalEvent, TeamCallSignalResult, TeamCallSignalType } from "./debateHub";

export type P2pVideoCallState = "connecting" | "connected" | "failed" | "ended";

export interface P2pVideoPeerOptions {
  sessionId: number;
  myUserId: number;
  peerUserId: number;
  localStream: MediaStream | null;
  iceServers: RTCIceServer[];
  sendSignal: (targetUserId: number, type: TeamCallSignalType, payload: string) => Promise<TeamCallSignalResult>;
  onState: (state: P2pVideoCallState) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  resendMs?: number;
  maxResends?: number;
}

const DEFAULT_RESEND_MS = 1500;
const DEFAULT_MAX_RESENDS = 15;

export class P2pVideoPeer {
  private pc: RTCPeerConnection | null = null;
  private clonedTracks: MediaStreamTrack[] = [];
  private remoteStream: MediaStream | null = null;
  private closed = false;
  private state: P2pVideoCallState = "connecting";
  private readonly polite: boolean;
  private makingOffer = false;
  private ignoreOffer = false;
  private queue: Promise<void> = Promise.resolve();
  private pendingIce: RTCIceCandidateInit[] = [];
  private localCandidates: string[] = [];
  private resendTimer: ReturnType<typeof setTimeout> | null = null;
  private resends = 0;

  constructor(private readonly opts: P2pVideoPeerOptions) {
    this.polite = opts.myUserId > opts.peerUserId;
  }

  public start(): void {
    if (this.closed || this.pc) return;
    if (typeof RTCPeerConnection === "undefined") {
      this.setState("failed");
      return;
    }

    const pc = new RTCPeerConnection({ iceServers: this.opts.iceServers });
    this.pc = pc;

    // Clone tracks so stopping this peer never stops the room's shared camera/mic stream
    const outboundStream = typeof MediaStream !== "undefined" ? new MediaStream() : null;
    let hasVideoTrack = false;
    let hasAudioTrack = false;
    if (this.opts.localStream) {
      for (const track of this.opts.localStream.getTracks()) {
        const clone = typeof track.clone === "function" ? track.clone() : track;
        this.clonedTracks.push(clone);
        if (clone.kind === "video") hasVideoTrack = true;
        if (clone.kind === "audio") hasAudioTrack = true;
        if (outboundStream) {
          outboundStream.addTrack(clone);
          pc.addTrack(clone, outboundStream);
        } else {
          pc.addTrack(clone);
        }
      }
    }
    // Ensure we always negotiate receiving both video & audio even if this side has audio-only or no devices
    if (!hasVideoTrack && typeof pc.addTransceiver === "function") {
      pc.addTransceiver("video", { direction: "recvonly" });
    }
    if (!hasAudioTrack && typeof pc.addTransceiver === "function") {
      pc.addTransceiver("audio", { direction: "recvonly" });
    }

    this.remoteStream = typeof MediaStream !== "undefined" ? new MediaStream() : null;
    pc.ontrack = (event) => {
      if (this.closed) return;
      if (this.remoteStream) {
        const existing = this.remoteStream.getTracks().some((t) => t.id === event.track.id);
        if (!existing) {
          this.remoteStream.addTrack(event.track);
        }
        // Emit a fresh MediaStream wrapper so React re-renders when video arrives after audio
        this.opts.onRemoteStream(new MediaStream(this.remoteStream.getTracks()));
      } else if (event.streams?.[0]) {
        this.opts.onRemoteStream(event.streams[0]);
      }
    };

    pc.onicecandidate = (event) => {
      if (this.closed || !event.candidate) return;
      const payload = JSON.stringify(event.candidate.toJSON());
      this.localCandidates.push(payload);
      void this.send("ice", payload);
    };

    pc.onnegotiationneeded = () => {
      if (this.closed) return;
      void this.makeOffer();
    };

    pc.onconnectionstatechange = () => {
      if (this.closed) return;
      if (pc.connectionState === "connected") {
        this.stopResend();
        this.setState("connected");
      } else if (pc.connectionState === "failed") {
        this.setState("failed");
      } else if (pc.connectionState === "connecting" || pc.connectionState === "new") {
        this.setState("connecting");
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.closed) return;
      if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
        this.stopResend();
        this.setState("connected");
      } else if (pc.iceConnectionState === "failed") {
        if (typeof pc.restartIce === "function" && !this.polite) {
          pc.restartIce();
        }
        this.setState("failed");
      }
    };

    // If no tracks triggered negotiationneeded (e.g. recvonly), kick off an offer from the impolite side
    if (!this.polite && this.clonedTracks.length === 0) {
      void this.makeOffer();
    }
  }

  public setVideoEnabled(enabled: boolean): void {
    for (const track of this.clonedTracks) {
      if (track.kind === "video") track.enabled = enabled;
    }
  }

  public setAudioEnabled(enabled: boolean): void {
    for (const track of this.clonedTracks) {
      if (track.kind === "audio") track.enabled = enabled;
    }
  }

  public handleSignal(event: TeamCallSignalEvent): void {
    if (this.closed) return;
    if (event.sessionId !== this.opts.sessionId || event.fromUserId !== this.opts.peerUserId) return;
    this.queue = this.queue
      .then(() => this.process(event))
      .catch((err) => {
        console.warn("P2P video call: failed to process signal", err);
      });
  }

  public stop(notifyPeer = true): void {
    if (this.closed) return;
    this.closed = true;
    this.stopResend();
    if (notifyPeer) {
      void this.opts.sendSignal(this.opts.peerUserId, "hangup", "{}");
    }
    for (const track of this.clonedTracks) {
      track.stop();
    }
    this.clonedTracks = [];
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onnegotiationneeded = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    this.opts.onRemoteStream(null);
    this.setState("ended");
  }

  private async makeOffer(): Promise<void> {
    const pc = this.pc;
    if (!pc || this.closed) return;
    try {
      this.makingOffer = true;
      await pc.setLocalDescription();
      if (this.closed || !pc.localDescription) return;
      await this.send("offer", JSON.stringify(pc.localDescription));
      this.scheduleResend();
    } catch (err) {
      console.warn("P2P video call: makeOffer failed", err);
    } finally {
      this.makingOffer = false;
    }
  }

  private async process(event: TeamCallSignalEvent): Promise<void> {
    const pc = this.pc;
    if (!pc || this.closed) return;

    if (event.type === "hangup") {
      this.remoteStream = typeof MediaStream !== "undefined" ? new MediaStream() : null;
      this.opts.onRemoteStream(null);
      this.setState("connecting");
      // Re-initiate offer if we are the impolite side so a refreshed peer reconnects automatically
      if (!this.polite) {
        this.resends = 0;
        void this.makeOffer();
      }
      return;
    }

    if (event.type === "offer" || event.type === "answer") {
      const description = JSON.parse(event.payload) as RTCSessionDescriptionInit;
      const collision = description.type === "offer" && (this.makingOffer || pc.signalingState !== "stable");
      this.ignoreOffer = !this.polite && collision;
      if (this.ignoreOffer) return;

      await pc.setRemoteDescription(description);
      if (description.type === "offer") {
        await pc.setLocalDescription();
        if (this.closed || !pc.localDescription) return;
        await this.send("answer", JSON.stringify(pc.localDescription));
        // Flush any already-gathered local ICE candidates so the offerer receives them immediately
        for (const cand of this.localCandidates) {
          void this.send("ice", cand);
        }
      } else {
        this.stopResend();
        // Flush all gathered ICE candidates now that the peer is definitely listening and has answered
        for (const cand of this.localCandidates) {
          void this.send("ice", cand);
        }
      }
      await this.flushPendingIce();
      return;
    }

    if (event.type === "ice") {
      const candidate = JSON.parse(event.payload) as RTCIceCandidateInit;
      if (!pc.remoteDescription) {
        this.pendingIce.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        if (!this.ignoreOffer) console.warn("P2P video call: addIceCandidate failed", err);
      }
    }
  }

  private async flushPendingIce(): Promise<void> {
    const pc = this.pc;
    if (!pc || this.closed) return;
    const queued = this.pendingIce;
    this.pendingIce = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore stale candidates
      }
    }
  }

  private async send(type: TeamCallSignalType, payload: string): Promise<void> {
    if (this.closed) return;
    try {
      await this.opts.sendSignal(this.opts.peerUserId, type, payload);
    } catch {
      // Non-fatal; resend timer retries offer if peer joined later
    }
  }

  private scheduleResend(): void {
    this.stopResend();
    const maxResends = this.opts.maxResends ?? DEFAULT_MAX_RESENDS;
    if (this.resends >= maxResends) return;
    this.resendTimer = setTimeout(() => {
      if (this.closed || !this.pc) return;
      if (this.pc.connectionState === "connected") return;
      if (this.pc.signalingState === "have-local-offer" && this.pc.localDescription) {
        this.resends += 1;
        void this.send("offer", JSON.stringify(this.pc.localDescription));
        for (const cand of this.localCandidates) {
          void this.send("ice", cand);
        }
        this.scheduleResend();
      }
    }, this.opts.resendMs ?? DEFAULT_RESEND_MS);
  }

  private stopResend(): void {
    if (this.resendTimer) {
      clearTimeout(this.resendTimer);
      this.resendTimer = null;
    }
  }

  private setState(next: P2pVideoCallState): void {
    if (this.state === next) return;
    this.state = next;
    this.opts.onState(next);
  }
}

