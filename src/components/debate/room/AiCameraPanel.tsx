import React from "react";
import { Camera, Loader2, Mic, MicOff, RotateCcw, Square, Video } from "lucide-react";
import type { FrameAnalysisResult } from "../../../types";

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
  hasActiveCamera: boolean;
  canSpeak: boolean;
  isPreparingRoom?: boolean;
  isAiGenerating: boolean;
  isTurnExpired: boolean;
  isDebateCompleted: boolean;
  liveFrameAnalysis: FrameAnalysisResult | null;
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
  hasActiveCamera,
  canSpeak,
  isPreparingRoom = false,
  isAiGenerating,
  isTurnExpired,
  isDebateCompleted,
  liveFrameAnalysis,
  liveInterimTranscript,
  liveSttStatus,
  recordingWarning = null,
  micLevel,
  micLabel,
  videoPreviewRef,
  overlayCanvasRef,
  hasTranscript = false,
  canReRecord = false,
  onToggleRecording,
  onReRecord,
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
  const showVideo = isRecording && hasActiveCamera;

  return (
    <aside
      data-testid="ai-camera-panel"
      className="w-full lg:w-[32%] lg:max-w-[400px] lg:min-w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0A1712] p-3 sm:p-4 flex flex-col gap-3 lg:h-full overflow-y-auto"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-[#008A64] dark:text-[#34D399] flex items-center justify-center">
            <Video size={15} />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-[#F8FAFC] leading-tight">
              Khung Camera &amp; Trình bày
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Phân tích biểu cảm &amp; giọng nói trực tiếp
            </p>
          </div>
        </div>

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
      </div>

      {/* Main Camera Viewport */}
      <div className="relative w-full aspect-video lg:aspect-auto lg:flex-1 lg:min-h-[240px] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-inner flex items-center justify-center">
        {/* Live video + YuNet bounding-box overlay (kept mounted so refs are never null) */}
        <video
          ref={videoPreviewRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${showVideo ? "block" : "hidden"}`}
        />
        <canvas
          ref={overlayCanvasRef}
          width={320}
          height={240}
          className={`absolute inset-0 w-full h-full pointer-events-none ${showVideo ? "block" : "hidden"}`}
        />

        {/* Video Overlay Badges */}
        {showVideo && (
          <>
            <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/75 backdrop-blur-xs text-[11px] font-bold text-white border border-white/10">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span>REC · {formatElapsed(recordingSeconds)}</span>
            </div>

            {liveFrameAnalysis && !liveFrameAnalysis.face_detected && (
              <div
                role="status"
                className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/50 backdrop-blur-xs text-[11px] font-medium text-amber-200 text-center"
              >
                Không nhận diện được khuôn mặt — vui lòng di chuyển vào giữa khung hình.
              </div>
            )}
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
        {isFinalizing && (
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
        {!isRecording && !isFinalizing && (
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

            {isAnalyzingMultimodal && (
              <div
                data-testid="multimodal-analyzing-notice"
                className="inline-flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-950/60 px-3 py-2 text-[11px] text-blue-200"
              >
                <Loader2 size={13} className="animate-spin shrink-0 text-blue-400" />
                <span>Đang phân tích giọng nói và biểu cảm. Bạn có thể kiểm tra nội dung lập luận trước khi gửi.</span>
              </div>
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
      {isRecording && (
        <div className="rounded-xl bg-slate-900 text-slate-200 border border-rose-500/40 p-3 space-y-2.5 text-xs shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-rose-400 font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
              {liveSttStatus === "connecting" ? "Đang kết nối nhận diện giọng nói..." : "Đang ghi âm"}
            </span>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400" title={micLabel || "Microphone"}>
              <span className="font-mono text-slate-300">{formatElapsed(recordingSeconds)}</span>
              <div className="w-16 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.max(0, micLevel))}%` }}
                />
              </div>
            </div>
          </div>

          <p className="text-[11px] text-amber-200/90 font-medium">
            Đang ghi âm – Bấm Dừng ghi âm khi bạn nói xong
          </p>

          {recordingWarning && (
            <div
              role="alert"
              data-testid="camera-recording-warning"
              className="rounded-lg border border-amber-400/50 bg-amber-950/70 px-2.5 py-1.5 text-[11px] font-medium text-amber-200"
            >
              {recordingWarning}
            </div>
          )}

          <p className="text-xs leading-relaxed min-h-[20px] max-h-20 overflow-y-auto">
            {liveInterimTranscript ? (
              <span className="italic text-slate-200">{liveInterimTranscript}</span>
            ) : (
              <span className="text-slate-400">
                {micLevel > 2
                  ? "Đang nhận tín hiệu giọng nói..."
                  : `Đang lắng nghe (${micLabel || "Mic mặc định"})...`}
              </span>
            )}
          </p>

          <button
            type="button"
            data-testid="stop-recording-btn"
            onClick={onToggleRecording}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-rose-950/40 transition-colors cursor-pointer"
          >
            <Square size={14} className="fill-current" />
            <span>Dừng ghi âm</span>
          </button>
        </div>
      )}
    </aside>
  );
};

export default AiCameraPanel;
