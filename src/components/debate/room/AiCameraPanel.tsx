import React, { useState } from "react";
import { Camera, ChevronDown, ChevronUp, Loader2, Mic, MicOff, RotateCcw, ShieldAlert, ShieldCheck, ShieldOff, Square, Video } from "lucide-react";
import type { FrameAnalysisResult } from "../../../types";
import { CAMERA_INTEGRITY_MESSAGES, type CameraIntegritySnapshot } from "../../../utils/cameraIntegrityMonitor";

export type VoiceRecordingState =
  | "IDLE"
  | "STARTING"
  | "RECORDING"
  | "STOPPING"
  | "FINALIZING_TRANSCRIPT"
  | "REVIEWING"
  | "SUBMITTING"
  | "WAITING_OPPONENT"
  | "ERROR";

export interface AiCameraPanelProps {
  isRecording: boolean;
  recordingState?: VoiceRecordingState;
  recordingSeconds?: number;
  isAnalyzingMultimodal: boolean;
  isTranscribingWhisper?: boolean;
  canRetryWhisper?: boolean;
  hasActiveCamera: boolean;
  canSpeak: boolean;
  isPreparingRoom?: boolean;
  isAiGenerating: boolean;
  isTurnExpired: boolean;
  isDebateCompleted: boolean;
  liveFrameAnalysis: FrameAnalysisResult | null;
  cameraIntegrity?: CameraIntegritySnapshot | null;
  liveInterimTranscript: string;
  liveSttStatus: "idle" | "connecting" | "connected" | "closed" | "error";
  recordingWarning?: string | null;
  micLevel: number;
  micLabel: string;
  videoPreviewRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  hasTranscript?: boolean;
  canReRecord?: boolean;
  onToggleRecording: () => void;
  onReRecord?: () => void;
  onRetryWhisper?: () => void;
}

const formatElapsed = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
};

/**
 * Left-hand camera & live delivery studio for AI practice debates.
 * Keeps the <video> and overlay <canvas> mounted at all times so DebateRoom's refs stay valid when recording starts.
 */
const AiCameraPanel: React.FC<AiCameraPanelProps> = ({
  isRecording,
  recordingState = "IDLE",
  recordingSeconds = 0,
  isAnalyzingMultimodal,
  isTranscribingWhisper = false,
  canRetryWhisper = false,
  hasActiveCamera,
  canSpeak,
  isPreparingRoom = false,
  isAiGenerating,
  isTurnExpired,
  isDebateCompleted,
  liveFrameAnalysis,
  cameraIntegrity = null,
  recordingWarning = null,
  micLevel,
  micLabel,
  videoPreviewRef,
  overlayCanvasRef,
  hasTranscript = false,
  canReRecord = false,
  onToggleRecording,
  onReRecord,
  onRetryWhisper,
}) => {
  const isFinalizing = recordingState === "STOPPING" || recordingState === "FINALIZING_TRANSCRIPT";
  const isStarting = recordingState === "STARTING";
  const isReviewing = recordingState === "REVIEWING";
  const canStartRecording =
    canSpeak &&
    !isPreparingRoom &&
    !isAiGenerating &&
    !isTurnExpired &&
    !isDebateCompleted &&
    !isRecording &&
    !isFinalizing &&
    !isStarting &&
    recordingState !== "SUBMITTING";
  const showVideo = hasActiveCamera && !isDebateCompleted;
  const [mobileCollapsed, setMobileCollapsed] = useState(false);

  return (
    <aside
      data-testid="ai-camera-panel"
      className="w-full lg:w-[32%] lg:max-w-[400px] lg:min-w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0A1712] p-2.5 sm:p-4 flex flex-col gap-2 sm:gap-3 lg:h-full overflow-y-auto"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 shrink-0 rounded-lg bg-emerald-500/10 text-[#008A64] dark:text-[#34D399] flex items-center justify-center">
            <Video size={15} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-[13px] font-bold text-slate-800 dark:text-[#F8FAFC] leading-tight whitespace-nowrap truncate">
              Khung Camera &amp; Trình bày
            </h2>
            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
              Phân tích biểu cảm &amp; giọng nói
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
          {(canStartRecording || isRecording) && onToggleRecording && (
            <button
              type="button"
              data-testid="ai-camera-record-btn"
              onClick={onToggleRecording}
              title={isRecording ? "Dừng nói" : "Bắt đầu nói"}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-xs transition-colors cursor-pointer ${
                isRecording
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              {isRecording ? <Square size={10} className="fill-current" /> : <Mic size={11} />}
              <span>{isRecording ? "Dừng nói" : "Bắt đầu nói"}</span>
            </button>
          )}
          {isRecording ? (
          <span
            data-testid="rec-status-badge"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          >
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            REC · {formatElapsed(recordingSeconds)}
          </span>
        ) : isFinalizing ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <Loader2 size={12} className="animate-spin" />
            Đang hoàn tất STT
          </span>
        ) : isReviewing ? (
          <span
            data-testid="review-status-badge"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-[#0B5ED7] dark:bg-blue-950/60 dark:text-blue-300"
          >
            <MicOff size={12} />
            Đã dừng ghi âm
          </span>
        ) : isPreparingRoom ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-100/80 text-[#0B5ED7] dark:bg-blue-950/60 dark:text-blue-300">
            <Loader2 size={12} className="animate-spin" />
            Đang chuẩn bị
          </span>
        ) : isAiGenerating ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            AI đang nói
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100/80 text-[#008A64] dark:bg-emerald-950/50 dark:text-emerald-300">
            {canStartRecording ? "Sẵn sàng" : "Chờ lượt"}
          </span>
        )}
          <button
            type="button"
            onClick={() => setMobileCollapsed((prev) => !prev)}
            aria-expanded={!mobileCollapsed}
            aria-label={mobileCollapsed ? "Mở rộng khung camera" : "Thu gọn khung camera"}
            title={mobileCollapsed ? "Mở rộng khung camera" : "Thu gọn khung camera"}
            className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {mobileCollapsed ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Main Camera Viewport */}
      <div
        className={`relative w-full aspect-video max-h-[180px] sm:max-h-[220px] lg:max-h-none lg:aspect-auto lg:flex-1 lg:min-h-[240px] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-inner items-center justify-center ${
          mobileCollapsed ? "hidden lg:flex" : "flex"
        }`}
      >
        {/* Live video + YuNet bounding-box overlay (kept mounted so refs are never null) */}
        <video
          ref={videoPreviewRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover -scale-x-100 ${showVideo ? "block" : "hidden"}`}
        />
        <canvas
          ref={overlayCanvasRef}
          width={320}
          height={240}
          className={`absolute inset-0 w-full h-full pointer-events-none -scale-x-100 ${showVideo ? "block" : "hidden"}`}
        />

        {/* Video Overlay Badges */}
        {showVideo && (
          <>
            {isRecording ? (
              <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/75 backdrop-blur-xs text-[11px] font-bold text-white border border-white/10">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span>REC · {formatElapsed(recordingSeconds)}</span>
              </div>
            ) : isFinalizing ? (
              <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-950/85 backdrop-blur-xs text-[11px] font-semibold text-amber-200 border border-amber-400/40">
                <Loader2 size={11} className="animate-spin" />
                <span>Đang hoàn tất STT...</span>
              </div>
            ) : (
              <div
                data-testid="camera-standby-monitoring-badge"
                className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/75 backdrop-blur-xs text-[11px] font-semibold text-slate-200 border border-white/10"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Camera đang giám sát</span>
              </div>
            )}

            {cameraIntegrity && (
              <div
                data-testid="camera-integrity-badge"
                className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-xs text-[11px] font-semibold border ${
                  cameraIntegrity.status === "MULTIPLE_FACES" || cameraIntegrity.status === "CAMERA_DISCONNECTED"
                    ? "bg-rose-950/85 border-rose-400/60 text-rose-200"
                    : cameraIntegrity.status === "NO_FACE" || cameraIntegrity.status === "DETECTION_UNAVAILABLE"
                      ? "bg-amber-950/85 border-amber-400/60 text-amber-200"
                      : cameraIntegrity.status === "VALID"
                        ? "bg-emerald-950/80 border-emerald-400/50 text-emerald-200"
                        : "bg-slate-900/75 border-white/15 text-slate-200"
                }`}
                title={cameraIntegrity.warningMessage || CAMERA_INTEGRITY_MESSAGES.valid}
              >
                {cameraIntegrity.status === "MULTIPLE_FACES" ||
                cameraIntegrity.status === "NO_FACE" ||
                cameraIntegrity.status === "CAMERA_DISCONNECTED" ||
                cameraIntegrity.status === "DETECTION_UNAVAILABLE" ? (
                  <ShieldAlert size={13} className="shrink-0" />
                ) : cameraIntegrity.status === "VALID" ? (
                  <ShieldCheck size={13} className="shrink-0" />
                ) : (
                  <ShieldOff size={13} className="shrink-0" />
                )}
                <span>
                  {cameraIntegrity.status === "VALID"
                    ? `${cameraIntegrity.detectedFaceCount} khuôn mặt`
                    : cameraIntegrity.status === "MULTIPLE_FACES"
                      ? `${cameraIntegrity.detectedFaceCount} khuôn mặt`
                      : cameraIntegrity.status === "NO_FACE"
                        ? "0 khuôn mặt"
                        : cameraIntegrity.status === "DETECTION_UNAVAILABLE"
                          ? "Lỗi kiểm tra"
                          : "Đang giám sát"}
                </span>
              </div>
            )}

            {cameraIntegrity?.warningMessage ? (
              <div
                role="alert"
                data-testid="camera-integrity-warning"
                className={`absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-xl border backdrop-blur-xs text-[11px] font-medium text-center ${
                  cameraIntegrity.status === "MULTIPLE_FACES" || cameraIntegrity.status === "CAMERA_DISCONNECTED"
                    ? "bg-rose-950/90 border-rose-400/60 text-rose-100"
                    : "bg-amber-950/90 border-amber-400/50 text-amber-200"
                }`}
              >
                <span>{cameraIntegrity.warningMessage}</span>
                {cameraIntegrity.warningCount > 0 && (
                  <span className="ml-1.5 opacity-80">
                    ({cameraIntegrity.warningCount} cảnh báo
                    {cameraIntegrity.anomalyDurationSeconds > 0 ? ` · ${cameraIntegrity.anomalyDurationSeconds}s` : ""})
                  </span>
                )}
              </div>
            ) : cameraIntegrity?.recoveryMessage ? (
              <div
                role="status"
                data-testid="camera-integrity-recovered"
                className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/50 backdrop-blur-xs text-[11px] font-medium text-emerald-200 text-center"
              >
                {cameraIntegrity.recoveryMessage}
              </div>
            ) : liveFrameAnalysis && !liveFrameAnalysis.face_detected ? (
              <div
                role="status"
                className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/50 backdrop-blur-xs text-[11px] font-medium text-amber-200 text-center"
              >
                Không nhận diện được khuôn mặt — vui lòng di chuyển vào giữa khung hình.
              </div>
            ) : null}
          </>
        )}

        {/* Audio-only Recording State */}
        {isRecording && !hasActiveCamera && (
          <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="w-16 h-16 rounded-full bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
              <Mic size={28} className="animate-pulse" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">Đang thu âm qua Micro</p>
              <p className="text-xs text-slate-400 max-w-xs">
                Đang ghi âm – Bấm Dừng ghi âm khi bạn nói xong.
              </p>
            </div>
          </div>
        )}

        {/* Finalizing Transcript State (Mic is already OFF) */}
        {isFinalizing && !showVideo && (
          <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
            <Loader2 size={32} className="animate-spin text-amber-400" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">Đang hoàn tất nhận diện giọng nói...</p>
              <p className="text-xs text-slate-400">
                Microphone đã tắt. Đang xử lý phần âm thanh cuối trước khi mở khóa ô nhập.
              </p>
            </div>
          </div>
        )}

        {/* Idle / Reviewing Camera Placeholder */}
        {!showVideo && !isRecording && !isFinalizing && (
          <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400">
              {isReviewing ? (
                <MicOff size={24} className="text-blue-400" />
              ) : canStartRecording ? (
                <Camera size={26} className="text-emerald-400" />
              ) : (
                <MicOff size={24} />
              )}
            </div>
            <div className="space-y-1 max-w-xs">
              <p className="text-sm font-bold text-slate-100">
                {isDebateCompleted
                  ? "Phiên tranh biện đã hoàn thành"
                  : isPreparingRoom
                    ? "Đang chuẩn bị phòng..."
                    : isTurnExpired
                      ? "Đã hết thời gian lượt nói"
                      : isAiGenerating
                        ? "Đối thủ AI đang phản hồi..."
                        : isReviewing
                          ? "Microphone đã tắt"
                          : "Camera đang ở chế độ chờ"}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isPreparingRoom
                  ? "Nút Bắt đầu ghi âm sẽ hiện sau khi phòng chuẩn bị xong."
                  : isReviewing
                    ? "Đã dừng ghi âm. Bạn có thể kiểm tra và chỉnh sửa nội dung trước khi gửi."
                    : canStartRecording
                      ? "Bấm Bắt đầu ghi âm để bật microphone và camera cho lượt phát biểu của bạn."
                      : "Camera sẽ tự bật khi bạn bắt đầu ghi âm ở lượt phát biểu của mình."}
              </p>
            </div>

            {(isAnalyzingMultimodal || isTranscribingWhisper) && (
              <div
                data-testid="multimodal-analyzing-notice"
                className="inline-flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-950/60 px-3 py-2 text-[11px] text-blue-200"
              >
                <Loader2 size={13} className="animate-spin shrink-0 text-blue-400" />
                <span>
                  {isTranscribingWhisper
                    ? "Đang chuyển giọng nói thành văn bản..."
                    : "Đang phân tích giọng nói và biểu cảm. Bạn có thể kiểm tra nội dung lập luận trước khi gửi."}
                </span>
              </div>
            )}

            {canRetryWhisper && !isTranscribingWhisper && onRetryWhisper && (
              <button
                type="button"
                data-testid="camera-retry-whisper-btn"
                onClick={onRetryWhisper}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-950/70 hover:bg-amber-900/70 px-3.5 py-2 text-xs font-bold text-amber-200 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Thử lại nhận diện</span>
              </button>
            )}

            {canStartRecording && !isReviewing && (
              <button
                type="button"
                data-testid="start-recording-btn"
                onClick={onToggleRecording}
                className="mt-1 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold shadow-md shadow-blue-950/40 transition-colors cursor-pointer"
              >
                <Mic size={15} />
                <span>{hasTranscript ? "Tiếp tục ghi âm" : "Bắt đầu ghi âm"}</span>
              </button>
            )}

            {isReviewing && canStartRecording && (
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="continue-recording-btn"
                  onClick={onToggleRecording}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold shadow-md shadow-blue-950/40 transition-colors cursor-pointer"
                >
                  <Mic size={14} />
                  <span>Tiếp tục ghi âm</span>
                </button>
                {canReRecord && onReRecord && (
                  <button
                    type="button"
                    data-testid="rerecord-btn"
                    onClick={onReRecord}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>Ghi âm lại từ đầu</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live STT, Mic Meter & Always-Accessible Red Stop Recording Button */}
      {/* Compact LIVE & Mic Meter Bar during recording (synced with 1v1/2v2) */}
      {isRecording && (
        <div className="shrink-0 space-y-2">
          {recordingWarning && (
            <div
              role="alert"
              data-testid="camera-recording-warning"
              className="rounded-lg border border-amber-400/50 bg-amber-950/70 px-2.5 py-1.5 text-[11px] font-medium text-amber-200"
            >
              {recordingWarning}
            </div>
          )}
          <div
            data-testid="ai-live-mic-bar"
            className="rounded-xl bg-slate-900 text-slate-200 border border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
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
              <span className="font-mono text-[11px] text-slate-400">{formatElapsed(recordingSeconds)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Privacy Notice */}
      <p
        data-testid="camera-privacy-notice"
        className={`text-[10.5px] leading-relaxed text-slate-500 dark:text-slate-400 text-center px-1 ${
          mobileCollapsed ? "hidden lg:block" : "hidden sm:block"
        }`}
      >
        Camera chỉ dùng để đếm số khuôn mặt và phân tích phong thái, không lưu ảnh nhận dạng danh tính.
      </p>
    </aside>
  );
};

export default AiCameraPanel;
