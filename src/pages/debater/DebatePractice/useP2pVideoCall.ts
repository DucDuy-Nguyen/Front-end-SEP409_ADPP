import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { debateApi } from "../../../api";
import { debateHubService, type TeamCallSignalEvent } from "../../../services/debateHub";
import { getIceServers } from "../../../services/teamCall";
import { P2pVideoPeer, type P2pVideoCallState } from "../../../services/p2pVideoCall";
import { cameraConstraints, micConstraints, readStoredMediaChoice } from "../../../services/mediaDevices";

export interface UseP2pVideoCallOptions {
  enabled: boolean;
  sessionId: number;
  myUserId: number | null;
  peerUserIds: number[];
  /** When false, outbound WebRTC audio is muted so only the active speaker's voice goes through (or user toggles). */
  autoMuteAudio?: boolean;
}

export interface UseP2pVideoCallResult {
  localStream: MediaStream | null;
  remoteStreams: Record<number, MediaStream>;
  peerStates: Record<number, P2pVideoCallState>;
  cameraEnabled: boolean;
  micEnabled: boolean;
  cameraError: string | null;
  toggleCamera: () => void;
  toggleMic: () => void;
  handleSignal: (event: TeamCallSignalEvent) => void;
  retryPeer: (peerUserId: number) => void;
}

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

export function useP2pVideoCall({
  enabled,
  sessionId,
  myUserId,
  peerUserIds,
  autoMuteAudio = false,
}: UseP2pVideoCallOptions): UseP2pVideoCallResult {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [devicesReady, setDevicesReady] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState<Record<number, MediaStream>>({});
  const [peerStates, setPeerStates] = useState<Record<number, P2pVideoCallState>>({});
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<number, P2pVideoPeer>>(new Map());
  const cameraEnabledRef = useRef(cameraEnabled);
  const micEnabledRef = useRef(micEnabled);
  const autoMuteAudioRef = useRef(autoMuteAudio);

  const peerKey = useMemo(
    () => [...new Set(peerUserIds.filter((id) => id > 0 && id !== myUserId))].sort((a, b) => a - b).join(","),
    [peerUserIds, myUserId]
  );

  // Acquire local camera + mic stream when P2P room is active
  useEffect(() => {
    if (!enabled || !myUserId || sessionId <= 0) return;
    let alive = true;

    const openDevices = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        if (alive) setCameraError("Trình duyệt không hỗ trợ camera/micro.");
        return;
      }
      const stored = readStoredMediaChoice();
      const audioConstraint = micConstraints(stored.micDeviceId);
      const videoConstraint = cameraConstraints(stored.cameraDeviceId, true);
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: videoConstraint,
        });
      } catch {
        // Fallback: try audio-only so user can still hear/talk
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false });
          if (alive) setCameraError("Không truy cập được camera (đang dùng micro).");
        } catch {
          if (alive) setCameraError("Chưa cấp quyền camera/micro — bạn vẫn có thể xem đối thủ.");
        }
      }
      if (!alive) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);
      setDevicesReady(true);
    };

    void openDevices();

    return () => {
      alive = false;
      setDevicesReady(false);
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    };
  }, [enabled, myUserId, sessionId]);

  // Connect WebRTC peers for every other human participant ONLY after local devices have been attempted
  useEffect(() => {
    if (!enabled || !devicesReady || !myUserId || sessionId <= 0 || !peerKey) return;
    let alive = true;
    const targets = peerKey.split(",").map(Number).filter(Boolean);
    const peersMap = peersRef.current;

    const startPeers = async () => {
      let iceServers: RTCIceServer[] = FALLBACK_ICE_SERVERS;
      try {
        if (typeof debateApi.getIceServers === "function") {
          iceServers = await getIceServers(sessionId, debateApi.getIceServers);
        }
      } catch {
        // Fallback to public STUN if ICE endpoint unavailable
      }
      if (!alive) return;

      // Clean up peers no longer in the room
      for (const [uid, peer] of peersMap.entries()) {
        if (!targets.includes(uid)) {
          peer.stop(true);
          peersMap.delete(uid);
        }
      }

      for (const peerUserId of targets) {
        if (peersMap.has(peerUserId)) continue;
        const peer = new P2pVideoPeer({
          sessionId,
          myUserId,
          peerUserId,
          localStream: localStreamRef.current,
          iceServers,
          sendSignal: (target, type, payload) =>
            typeof debateHubService.sendRoomVideoSignal === "function"
              ? debateHubService.sendRoomVideoSignal(target, type, payload)
              : Promise.resolve({ ok: true, code: null }),
          onState: (state) => {
            if (!alive) return;
            setPeerStates((prev) => ({ ...prev, [peerUserId]: state }));
          },
          onRemoteStream: (stream) => {
            if (!alive) return;
            setRemoteStreams((prev) => {
              if (!stream) {
                const copy = { ...prev };
                delete copy[peerUserId];
                return copy;
              }
              return { ...prev, [peerUserId]: stream };
            });
          },
        });
        peersMap.set(peerUserId, peer);
        peer.start();
        peer.setVideoEnabled(cameraEnabledRef.current);
        peer.setAudioEnabled(micEnabledRef.current && !autoMuteAudioRef.current);
      }
    };

    void startPeers();

    return () => {
      alive = false;
      for (const peer of peersMap.values()) {
        peer.stop(true);
      }
      peersMap.clear();
      setRemoteStreams({});
      setPeerStates({});
    };
  }, [enabled, devicesReady, myUserId, sessionId, peerKey, retryNonce]);

  // Sync mute state when autoMuteAudio changes
  useEffect(() => {
    autoMuteAudioRef.current = autoMuteAudio;
    const effectiveAudio = micEnabled && !autoMuteAudio;
    for (const peer of peersRef.current.values()) {
      peer.setAudioEnabled(effectiveAudio);
    }
  }, [micEnabled, autoMuteAudio]);

  const toggleCamera = useCallback(() => {
    setCameraEnabled((prev) => {
      const next = !prev;
      cameraEnabledRef.current = next;
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
      for (const peer of peersRef.current.values()) {
        peer.setVideoEnabled(next);
      }
      return next;
    });
  }, []);

  const toggleMic = useCallback(() => {
    setMicEnabled((prev) => {
      const next = !prev;
      micEnabledRef.current = next;
      const effectiveAudio = next && !autoMuteAudio;
      for (const peer of peersRef.current.values()) {
        peer.setAudioEnabled(effectiveAudio);
      }
      return next;
    });
  }, [autoMuteAudio]);

  const handleSignal = useCallback((event: TeamCallSignalEvent) => {
    const peer = peersRef.current.get(event.fromUserId);
    peer?.handleSignal(event);
  }, []);

  const retryPeer = useCallback((peerUserId: number) => {
    const existing = peersRef.current.get(peerUserId);
    if (existing) {
      existing.stop(false);
      peersRef.current.delete(peerUserId);
    }
    setRetryNonce((n) => n + 1);
  }, []);

  return {
    localStream,
    remoteStreams,
    peerStates,
    cameraEnabled,
    micEnabled,
    cameraError,
    toggleCamera,
    toggleMic,
    handleSignal,
    retryPeer,
  };
}
