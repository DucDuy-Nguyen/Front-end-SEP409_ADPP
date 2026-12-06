import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import debateApi from "../api/debateApi";
import { debateHubService, type RoomVideoSignalEvent } from "../services/debateHub";
import { RoomVideoMesh, type RoomVideoPeerState } from "../services/roomVideo";

interface Params {
  sessionId: number;
  myUserId: number | null;
  /** I am a debater of the room: I publish my camera. Everyone else only watches. */
  isDebater: boolean;
  /** Debaters of the room (not AI). */
  debaterIds: number[];
  /** The shared room stream (device check); null for viewers. */
  localStream: MediaStream | null;
  enabled: boolean;
  /** Goes up each time the room hub (re)joined: the requests are sent then. */
  joinedKey: number;
  /** Keep my microphone off for the others whatever the switch says (e.g. not my turn). */
  muteMic?: boolean;
  /** Keep my microphone forced ON and non-mutable while actively recording a speech in 1v1/2v2. */
  forceMicOn?: boolean;
}

const fetchIce = async (sessionId: number): Promise<RTCIceServer[]> => {
  const res = await debateApi.getRoomVideoIceServers(sessionId);
  return res?.success && Array.isArray(res.data?.iceServers) ? (res.data.iceServers as RTCIceServer[]) : [];
};

/** Room video (see services/roomVideo): the remote cameras, my camera/mic switches and the hub handlers. */
export function useRoomVideo({ sessionId, myUserId, isDebater, debaterIds, localStream, enabled, joinedKey, muteMic = false, forceMicOn = false }: Params) {
  const [streams, setStreams] = useState<Record<number, MediaStream>>({});
  const [states, setStates] = useState<Record<number, RoomVideoPeerState>>({});
  const [cameraOn, setCameraOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const meshRef = useRef<RoomVideoMesh | null>(null);
  const debaterKey = useMemo(() => [...new Set(debaterIds.map(Number))].sort((a, b) => a - b).join(","), [debaterIds]);
  const debatersRef = useRef<number[]>([]);
  debatersRef.current = debaterKey ? debaterKey.split(",").map(Number) : [];
  const active = enabled && myUserId != null && Number.isFinite(sessionId) && sessionId > 0;

  useEffect(() => {
    if (!active || myUserId == null) return;
    const mesh = new RoomVideoMesh({
      sessionId,
      myUserId: Number(myUserId),
      isDebater,
      debaterIds: debatersRef.current,
      getIceServers: () => fetchIce(sessionId),
      send: (to, type, payload) => debateHubService.sendRoomVideoSignal(to, type, payload),
      onRemoteStream: (publisherId, stream) =>
        setStreams((prev) => {
          const next = { ...prev };
          if (stream) next[publisherId] = stream;
          else delete next[publisherId];
          return next;
        }),
      onPeerState: (publisherId, state) => setStates((prev) => ({ ...prev, [publisherId]: state })),
    });
    meshRef.current = mesh;
    return () => {
      mesh.stop();
      if (meshRef.current === mesh) meshRef.current = null;
      setStreams({});
      setStates({});
    };
  }, [active, sessionId, myUserId, isDebater]);

  // My stream (publishers only: a viewer never hands its camera over)
  useEffect(() => {
    meshRef.current?.setLocalStream(isDebater ? localStream : null);
    // A new mesh (other session or user) gets the stream again
  }, [localStream, isDebater, active, sessionId, myUserId]);

  useEffect(() => {
    meshRef.current?.updateDebaters(debatersRef.current);
  }, [debaterKey]);

  // Joined (or joined again after a reconnect): ask every debater
  useEffect(() => {
    if (active && joinedKey > 0) meshRef.current?.start();
  }, [active, joinedKey]);

  const handleSignal = useCallback((e: RoomVideoSignalEvent) => meshRef.current?.handleSignal(e), []);
  const handleUserJoined = useCallback((userId: number) => meshRef.current?.onUserJoined(userId), []);
  const handleUserLeft = useCallback((userId: number) => meshRef.current?.onUserLeft(userId), []);

  const toggleCamera = useCallback(() => {
    setCameraOn((on) => {
      meshRef.current?.setCameraEnabled(!on);
      return !on;
    });
  }, []);
  const toggleMic = useCallback(() => {
    if (forceMicOn) return;
    setMicOn((on) => !on);
  }, [forceMicOn]);

  // Automatically turn ON the main room mic whenever recording starts
  useEffect(() => {
    if (forceMicOn) setMicOn(true);
  }, [forceMicOn]);

  // What the others hear: my switch (forced ON while recording), and never while muted (not my turn)
  useEffect(() => {
    meshRef.current?.setMicEnabled((micOn || forceMicOn) && !muteMic);
    // Also for a new mesh (other session, user or role): it starts with the mic on
  }, [micOn, forceMicOn, muteMic, active, sessionId, myUserId, isDebater]);
  const retry = useCallback((publisherId: number) => meshRef.current?.retry(publisherId), []);

  return { streams, states, cameraOn, micOn, toggleCamera, toggleMic, retry, handleSignal, handleUserJoined, handleUserLeft };
}

export default useRoomVideo;
