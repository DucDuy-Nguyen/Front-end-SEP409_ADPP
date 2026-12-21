import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, LogOut, Mic, MicOff, RefreshCw, User, Video, VideoOff, Volume2, WifiOff } from "lucide-react";
import type { FrameAnalysisResult } from "../../../types";
import type { P2pVideoCallState } from "../../../services/p2pVideoCall";
import type { CameraIntegritySnapshot } from "../../../utils/cameraIntegrityMonitor";

export interface P2pPeerInfo {
  userId: number;
  name: string;
  sideLabel: "Ủng hộ" | "Phản đối";
  isOpponent: boolean;
  avatarUrl?: string | null;
  connectionStatus?: "Connected" | "Disconnected" | "LeftMatch" | "Reconnecting" | string;
}

export interface P2pCameraPanelProps {
  myName: string;
  mySideLabel: "Ủng hộ" | "Phản đối";
  peers: P2pPeerInfo[];
  localStream: MediaStream | null;
  remoteStreams: Record<number, MediaStream>;
  peerStates: Record<number, P2pVideoCallState>;
  cameraEnabled: boolean;
  micEnabled: boolean;
  isMicLockedByTurn?: boolean;
  micLockReason?: "opponent" | "teammate" | null;
  cameraError: string | null;
  isRecording: boolean;
  canRecord?: boolean;
  isAnalyzingMultimodal: boolean;
  hasActiveCamera: boolean;
  remoteSpeakingUserId: number | null;
  liveFrameAnalysis: FrameAnalysisResult | null;
  cameraIntegrity?: CameraIntegritySnapshot | null;
  liveInterimTranscript: string;
  liveSttStatus: "idle" | "connecting" | "connected" | "closed" | "error";
  micLevel: number;
  micLabel: string;
  videoPreviewRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onToggleRecording?: () => void;
  onRetryPeer: (userId: number) => void;
}

const RemoteVideoTile: React.FC<{
  peer: P2pPeerInfo;
  stream: MediaStream | undefined;
  state: P2pVideoCallState | undefined;
  isSpeaking: boolean;
  onRetry: () => void;
}> = ({ peer, stream, state, isSpeaking, onRetry }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [hasVideoFrame, setHasVideoFrame] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (videoEl) {
      if (videoEl.srcObject !== (stream ?? null)) {
        videoEl.srcObject = stream ?? null;
      }
      if (stream) {
        const p = videoEl.play?.();
        if (p && typeof p.catch === "function") void p.catch(() => {});
      }
    }

    const audioEl = audioRef.current;
    if (audioEl) {
      if (audioEl.srcObject !== (stream ?? null)) {
        audioEl.srcObject = stream ?? null;
      }
      if (stream) {
        const p = audioEl.play?.();
        if (p && typeof p.then === "function") {
          p.then(() => setAudioBlocked(false)).catch(() => setAudioBlocked(true));
        }
      }
    }
  }, [stream]);

  const handleUnlockAudio = () => {
    const audioEl = audioRef.current;
    const videoEl = videoRef.current;
    const p1 = audioEl?.play?.();
    if (p1 && typeof p1.then === "function") {
      p1.then(() => setAudioBlocked(false)).catch(() => {});
    } else {
      setAudioBlocked(false);
    }
    const p2 = videoEl?.play?.();
    if (p2 && typeof p2.catch === "function") void p2.catch(() => {});
  };

  const hasVideoTrack = Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === "live"));
  const showRemoteVideo = hasVideoTrack && (state === "connected" || hasVideoFrame);

  return (
    <div
      data-testid={`p2p-remote-camera-${peer.userId}`}
      className={`relative w-full h-[116px] sm:h-[145px] lg:h-full lg:min-h-[140px] rounded-xl lg:rounded-2xl overflow-hidden bg-slate-950 border transition-all flex items-center justify-center ${
        isSpeaking
          ? "border-emerald-400 ring-2 ring-emerald-400/70 shadow-lg shadow-emerald-500/20"
          : "border-slate-800"
      }`}
    >
      {isSpeaking && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-2xl ring-2 ring-emerald-400 animate-pulse"
        />
      )}
      {/* Dedicated audio element (never display:none) so remote voice plays even if opponent has no webcam */}
      <audio ref={audioRef} autoPlay playsInline className="sr-only" />

      {/* Video element muted to guarantee smooth autoplay; audio comes from the dedicated <audio> element */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedData={() => setHasVideoFrame(true)}
        onPlaying={() => setHasVideoFrame(true)}
        className={`w-full h-full object-cover object-center ${showRemoteVideo ? "block" : "hidden"}`}
      />

      {!showRemoteVideo && (
        <div className="flex flex-col items-center justify-center gap-2 p-4 pt-9 text-center">
          <div className="relative">
            <div className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center overflow-hidden">
              {peer.avatarUrl ? (
                <img src={peer.avatarUrl} alt={peer.name} className="w-full h-full object-cover" />
              ) : (
                <User size={20} />
              )}
            </div>
            {(peer.connectionStatus === "Disconnected" || peer.connectionStatus === "LeftMatch") && (
              <span
                data-testid={`p2p-peer-disconnected-icon-${peer.userId}`}
                title={peer.connectionStatus === "Disconnected" ? "Mất kết nối" : "Đã rời trận"}
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-rose-600 text-white border-2 border-slate-950 flex items-center justify-center"
              >
                {peer.connectionStatus === "Disconnected" ? <WifiOff size={10} /> : <LogOut size={10} />}
              </span>
            )}
          </div>
          <p className="text-xs font-bold text-slate-200 truncate max-w-[200px]">{peer.name}</p>
          {state === "failed" ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
            >
              <RefreshCw size={11} />
              <span>Kết nối lại</span>
            </button>
          ) : (
            <p className="text-[11px] text-slate-400">
              {state === "connected"
                ? peer.isOpponent
                  ? "Đối thủ đang tắt camera"
                  : "Đồng đội đang tắt camera"
                : peer.isOpponent
                ? "Đang kết nối camera đối thủ..."
                : "Đang kết nối camera đồng đội..."}
            </p>
          )}
        </div>
      )}

      {/* Autoplay unlock button if Chrome/Edge blocked remote audio */}
      {audioBlocked && state === "connected" && (
        <button
          type="button"
          onClick={handleUnlockAudio}
          className="absolute bottom-9 right-2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-bold shadow cursor-pointer"
        >
          <Volume2 size={11} />
          <span>{peer.isOpponent ? "Bật tiếng đối thủ" : "Bật tiếng đồng đội"}</span>
        </button>
      )}

      {/* Top status bar: teammate tag (left) & live/disconnect badge (right) — never overlaps name */}
      <div className="absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-1 pointer-events-none">
        <div className="flex items-center gap-1 min-w-0">
          {!peer.isOpponent && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-600/90 text-white text-[9px] font-bold shrink-0 shadow-xs">
              Đồng đội
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isSpeaking && (
            <div className="px-2 py-0.5 rounded-full bg-emerald-600 text-[9px] font-bold text-white uppercase tracking-wide animate-pulse shadow-xs">
              Đang nói
            </div>
          )}
          {!isSpeaking && (peer.connectionStatus === "Disconnected" || peer.connectionStatus === "LeftMatch" || peer.connectionStatus === "Reconnecting") && (
            <div
              data-testid={`p2p-peer-status-${peer.userId}`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold text-white shadow-xs ${
                peer.connectionStatus === "Disconnected"
                  ? "bg-rose-600/90"
                  : peer.connectionStatus === "Reconnecting"
                    ? "bg-blue-600/90"
                    : "bg-amber-600/90"
              }`}
            >
              {peer.connectionStatus === "Disconnected" ? (
                <WifiOff size={9} aria-hidden="true" />
              ) : peer.connectionStatus === "Reconnecting" ? (
                <RefreshCw size={9} className="animate-spin" aria-hidden="true" />
              ) : (
                <LogOut size={9} aria-hidden="true" />
              )}
              <span>
                {peer.connectionStatus === "Disconnected"
                  ? "Mất kết nối"
                  : peer.connectionStatus === "Reconnecting"
                    ? "Đang kết nối lại"
                    : "Đã rời trận"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom full-width name & side bar — always clearly readable in both 1v1 and 2v2 */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-1.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-2.5 pb-2 pt-6 pointer-events-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isSpeaking
                ? "bg-emerald-400 animate-ping"
                : state === "connected"
                ? "bg-emerald-400"
                : "bg-amber-400 animate-pulse"
            }`}
          />
          <span className="truncate text-[11px] font-semibold text-white drop-shadow-xs" title={peer.name}>
            {peer.name}
          </span>
        </div>
        <span
          className={`shrink-0 rounded-full px-1.5 py-px text-[9px] font-bold ${
            peer.sideLabel === "Ủng hộ"
              ? "bg-blue-500/85 text-white"
              : "bg-rose-500/85 text-white"
          }`}
        >
          {peer.sideLabel === "Ủng hộ" ? "PRO" : "CON"}
        </span>
      </div>
    </div>
  );
};

/**
 * Left-hand dual live camera panel for P2P (1v1 & 2v2) debates:
 * - Top: live WebRTC remote camera(s) of the opponent(s) / other players
 * - Bottom: live local camera + DeepFace YuNet emotion overlay during recording + quick cam/mic controls
 */
const P2pCameraPanel: React.FC<P2pCameraPanelProps> = ({
  myName,
  mySideLabel,
  peers,
  localStream,
  remoteStreams,
  peerStates,
  cameraEnabled,
  micEnabled,
  isMicLockedByTurn = false,
  micLockReason = null,
  cameraError,
  isRecording,
  canRecord = false,
  isAnalyzingMultimodal,
  hasActiveCamera,
  remoteSpeakingUserId,
  liveFrameAnalysis,
  cameraIntegrity = null,
  micLevel,
  micLabel,
  videoPreviewRef,
  overlayCanvasRef,
  onToggleCamera,
  onToggleMic,
  onToggleRecording,
  onRetryPeer,
}) => {
  const localMirrorRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = localMirrorRef.current;
    if (!el) return;
    if (el.srcObject !== (localStream ?? null)) {
      el.srcObject = localStream ?? null;
    }
    if (localStream) {
      const p = el.play?.();
      if (p && typeof p.catch === "function") void p.catch(() => {});
    }
  }, [localStream]);

  const showRecordingVideo = isRecording && hasActiveCamera;
  const hasLiveLocalStream = Boolean(
    localStream && cameraEnabled && localStream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled)
  );
  const showLocalMirror = !showRecordingVideo && hasLiveLocalStream;
  const effectiveMicOn = (micEnabled || isRecording) && !isMicLockedByTurn;
  const isMicLockedOnForRecording = isRecording && !isMicLockedByTurn;
  const micLockLabel =
    micLockReason === "teammate" ? "Tắt mic (lượt đồng đội)" : "Tắt mic (lượt đối thủ)";
  const opponents = peers.filter((p) => p.isOpponent);
  const teammates = peers.filter((p) => !p.isOpponent);
  const isTwoPlayerView = opponents.length <= 1 && teammates.length === 0;
  const [mobileCollapsed, setMobileCollapsed] = useState(false);

  return (
    <aside
      data-testid="p2p-camera-panel"
      className="w-full lg:w-[32%] lg:max-w-[380px] lg:min-w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0A1322] p-2.5 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5 lg:h-full lg:overflow-y-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-[#0B5ED7] dark:text-[#60A5FA] flex items-center justify-center">
            <Video size={15} />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-[#F8FAFC] leading-tight">
              Camera Trực Tiếp 2 Bên
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isMicLockedByTurn ? micLockLabel : "Kết nối WebRTC thời gian thực"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCamera}
            aria-label={cameraEnabled ? "Tắt camera" : "Bật camera"}
            title={cameraEnabled ? "Tắt camera" : "Bật camera"}
            className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
              cameraEnabled
                ? "bg-white dark:bg-[#111E33] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
                : "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-600"
            }`}
          >
            {cameraEnabled ? <Video size={14} /> : <VideoOff size={14} />}
          </button>
          <button
            type="button"
            onClick={isMicLockedOnForRecording ? undefined : onToggleMic}
            disabled={isMicLockedByTurn || isMicLockedOnForRecording}
            aria-label={
              isMicLockedByTurn
                ? micLockLabel
                : isMicLockedOnForRecording
                ? "Đang ghi âm — mic tổng tự động bật và không thể tắt"
                : effectiveMicOn
                ? "Tắt micro gọi trực tiếp"
                : "Bật micro gọi trực tiếp"
            }
            title={
              isMicLockedByTurn
                ? micLockLabel
                : isMicLockedOnForRecording
                ? "Đang ghi âm — mic tổng tự động bật và không thể tắt"
                : effectiveMicOn
                ? "Tắt tiếng gửi sang đối thủ"
                : "Bật tiếng gửi sang đối thủ"
            }
            className={`p-1.5 rounded-lg border text-xs transition-colors ${
              isMicLockedByTurn
                ? "bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed"
                : isMicLockedOnForRecording
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-600 dark:text-emerald-400 cursor-not-allowed"
                : effectiveMicOn
                ? "bg-white dark:bg-[#111E33] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                : "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-600 cursor-pointer"
            }`}
          >
            {effectiveMicOn ? <Mic size={14} /> : <MicOff size={14} />}
          </button>
          <button
            type="button"
            onClick={() => setMobileCollapsed((prev) => !prev)}
            aria-expanded={!mobileCollapsed}
            aria-label={mobileCollapsed ? "Mở rộng khung camera" : "Thu gọn khung camera"}
            title={mobileCollapsed ? "Mở rộng khung camera" : "Thu gọn khung camera"}
            className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111E33] text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {mobileCollapsed ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* EQUAL 50/50 SPLIT on desktop; compact side-by-side (1v1) or compact 2x2 (2v2) on mobile */}
      <div
        className={`flex-1 min-h-0 ${
          mobileCollapsed
            ? "hidden lg:flex lg:flex-col lg:gap-2.5"
            : isTwoPlayerView
              ? "grid grid-cols-2 gap-2 lg:flex lg:flex-col lg:gap-2.5"
              : "flex flex-col gap-1.5 lg:gap-2.5"
        }`}
      >
        {/* TOP HALF: Opponents */}
        <div
          className={`flex-1 min-h-0 ${
            opponents.length > 1 ? "grid grid-cols-2 gap-1.5 lg:gap-2.5" : "flex"
          }`}
        >
          {opponents.length === 0 ? (
            <div className="w-full h-[116px] sm:h-[145px] lg:h-full lg:min-h-[140px] rounded-xl lg:rounded-2xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center gap-1.5 p-3 text-center">
              <User size={22} className="text-slate-500" />
              <p className="text-[11px] sm:text-xs font-semibold text-slate-300">Đang chờ đối thủ vào phòng...</p>
            </div>
          ) : (
            opponents.map((peer) => (
              <RemoteVideoTile
                key={peer.userId}
                peer={peer}
                stream={remoteStreams[peer.userId]}
                state={peerStates[peer.userId]}
                isSpeaking={remoteSpeakingUserId === peer.userId}
                onRetry={() => onRetryPeer(peer.userId)}
              />
            ))
          )}
        </div>

        {/* BOTTOM HALF: My Camera (+ Teammate side-by-side in 2v2) */}
        <div
          className={`flex-1 min-h-0 ${
            teammates.length > 0 ? "grid grid-cols-2 gap-1.5 lg:gap-2.5" : "flex"
          }`}
        >
        <div
          data-testid="p2p-local-camera"
          className={`relative w-full h-[116px] sm:h-[145px] lg:h-full lg:min-h-[140px] rounded-xl lg:rounded-2xl overflow-hidden bg-slate-950 border transition-all flex items-center justify-center ${
            isRecording
              ? "border-emerald-400 ring-2 ring-emerald-400/70 shadow-lg shadow-emerald-500/20"
              : "border-slate-800"
          }`}
        >
        {isRecording && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 rounded-2xl ring-2 ring-emerald-400 animate-pulse"
          />
        )}
        {/* Recording video + YuNet bounding-box canvas (always mounted so refs stay valid) */}
        <video
          ref={videoPreviewRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover object-center -scale-x-100 ${showRecordingVideo ? "block" : "hidden"}`}
        />
        <canvas
          ref={overlayCanvasRef}
          width={320}
          height={240}
          className={`absolute inset-0 w-full h-full pointer-events-none -scale-x-100 ${showRecordingVideo ? "block" : "hidden"}`}
        />

        {/* Continuous local P2P video preview when not recording */}
        <video
          ref={localMirrorRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover object-center -scale-x-100 ${showLocalMirror ? "block" : "hidden"}`}
        />

        {/* Placeholder when camera is off or unavailable */}
        {!showRecordingVideo && !showLocalMirror && !isAnalyzingMultimodal && (
          <div className="flex flex-col items-center justify-center gap-2 p-4 pt-9 text-center">
            <div className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700 text-slate-400 flex items-center justify-center">
              {cameraEnabled ? <Video size={20} /> : <VideoOff size={20} />}
            </div>
            <p className="text-xs font-semibold text-slate-200">
              {!cameraEnabled ? "Bạn đã tắt camera" : cameraError || "Đang bật camera của bạn..."}
            </p>
          </div>
        )}

        {isAnalyzingMultimodal && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2 p-4 text-center">
            <Loader2 size={24} className="animate-spin text-blue-400" />
            <p className="text-xs font-bold text-white">Đang phân tích giọng nói &amp; biểu cảm...</p>
          </div>
        )}

        {/* Top status bar: compact LIVE / speaking badge + direct Speak/Stop Mic button on camera */}
        <div className="absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-1 pointer-events-none">
          <div className="flex items-center gap-1">
            {isRecording && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-[9px] font-bold text-white uppercase tracking-wide animate-pulse shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                LIVE
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 pointer-events-auto">
            {onToggleRecording && (canRecord || isRecording) && (
              <button
                type="button"
                onClick={onToggleRecording}
                data-testid="p2p-camera-record-btn"
                title={isRecording ? "Dừng ghi âm" : "Bắt đầu nói (Mic)"}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold shadow-md transition-all cursor-pointer ${
                  isRecording
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                {isRecording ? <MicOff size={11} aria-hidden="true" /> : <Mic size={11} aria-hidden="true" />}
                <span>{isRecording ? "Dừng nói" : "Bắt đầu nói"}</span>
              </button>
            )}
            {!effectiveMicOn && !isRecording && (
              <div
                title={isMicLockedByTurn ? micLockLabel : "Mic đang tắt"}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-900/85 border border-rose-400/40 text-[9px] font-semibold text-rose-300 shadow-xs"
              >
                <MicOff size={9} aria-hidden="true" />
                <span>Mic tắt</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom full-width name & side bar — always clearly readable */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-1.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-2.5 pb-2 pt-6 pointer-events-none">
          <div className="flex items-center gap-1.5 min-w-0">
            {isRecording ? (
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            )}
            <span className="truncate text-[11px] font-semibold text-white drop-shadow-xs" title={`${myName} (Bạn)`}>
              {myName} (Bạn)
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-1.5 py-px text-[9px] font-bold ${
              mySideLabel === "Ủng hộ"
                ? "bg-blue-500/85 text-white"
                : "bg-rose-500/85 text-white"
            }`}
          >
            {mySideLabel === "Ủng hộ" ? "PRO" : "CON"}
          </span>
        </div>

        {/* Single-person camera integrity warning for this participant's personal camera */}
        {showRecordingVideo && cameraIntegrity?.warningMessage ? (
          <div
            role="alert"
            data-testid="p2p-camera-integrity-warning"
            className={`absolute bottom-9 left-2 right-2 z-20 px-2.5 py-1.5 rounded-xl border backdrop-blur-xs text-[10px] font-medium text-center ${
              cameraIntegrity.status === "MULTIPLE_FACES" || cameraIntegrity.status === "CAMERA_DISCONNECTED"
                ? "bg-rose-950/90 border-rose-400/60 text-rose-100"
                : "bg-amber-950/90 border-amber-400/50 text-amber-200"
            }`}
          >
            {cameraIntegrity.warningMessage}
          </div>
        ) : showRecordingVideo && cameraIntegrity?.recoveryMessage ? (
          <div
            role="status"
            className="absolute bottom-9 left-2 right-2 z-20 px-2.5 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/50 backdrop-blur-xs text-[10px] font-medium text-emerald-200 text-center"
          >
            {cameraIntegrity.recoveryMessage}
          </div>
        ) : showRecordingVideo && liveFrameAnalysis && !liveFrameAnalysis.face_detected ? (
          <div
            role="status"
            className="absolute bottom-9 left-2 right-2 z-20 px-2.5 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/50 backdrop-blur-xs text-[10px] font-medium text-amber-200 text-center"
          >
            Không nhận diện được khuôn mặt — vui lòng di chuyển vào giữa khung hình.
          </div>
        ) : null}
        </div>

        {/* Teammate camera tile(s) beside you in 2v2 */}
        {teammates.map((peer) => (
          <RemoteVideoTile
            key={peer.userId}
            peer={peer}
            stream={remoteStreams[peer.userId]}
            state={peerStates[peer.userId]}
            isSpeaking={remoteSpeakingUserId === peer.userId}
            onRetry={() => onRetryPeer(peer.userId)}
          />
        ))}
        </div>
      </div>

      {/* Compact LIVE & Mic Meter Bar during recording (no verbose status text) */}
      {isRecording && (
        <div
          data-testid="p2p-live-mic-bar"
          className="shrink-0 rounded-xl bg-slate-900 text-slate-200 border border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-bold text-rose-400 tracking-wide">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            LIVE
          </span>
          <div className="flex items-center gap-2 text-[11px] text-slate-300" title={micLabel || "Microphone"}>
            <Mic size={13} className="text-emerald-400 shrink-0" aria-hidden="true" />
            <div className="w-24 h-1.5 bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-75"
                style={{ width: `${Math.min(100, Math.max(0, micLevel))}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

export default P2pCameraPanel;

