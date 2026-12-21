import React, { useRef, useEffect } from "react";
import { Mic, Send, Lightbulb, BookOpen, Loader2, Video, Sparkles, Target, Square, Lock, RotateCcw, SkipForward, Volume2 } from "lucide-react";
import { DebateRoleInRoom, FrameAnalysisResult } from "../../../types";
import type { VoiceRecordingState } from "./AiCameraPanel";

export interface DebateComposerProps {
  argumentText: string;
  isAiGenerating?: boolean;
  isSubmitting?: boolean;
  isRecording?: boolean;
  recordingState?: VoiceRecordingState;
  isFinalizingTranscript?: boolean;
  isAnalyzingMultimodal?: boolean;
  isTranscribingWhisper?: boolean;
  canRetryWhisper?: boolean;
  liveInterimTranscript?: string;
  liveSttStatus?: "idle" | "connecting" | "connected" | "closed" | "error";
  recordingWarning?: string | null;
  micLevel?: number;
  micLabel?: string;
  liveFrameAnalysis?: FrameAnalysisResult | null;
  videoPreviewRef?: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  hasActiveCamera?: boolean;
  isTurnExpired?: boolean;
  isDebateCompleted?: boolean;
  canSpeak: boolean;
  cannotSpeakReason?: string;
  userRoleInRoom?: DebateRoleInRoom;
  activeSidebarTab?: string | null;
  hasNewEvaluation?: boolean;
  latestScore?: number | null;
  hideRecordingBanner?: boolean;
  canReRecord?: boolean;
  onArgumentChange: (text: string) => void;
  onSend: () => void;
  onToggleRecording: () => void;
  onReRecord?: () => void;
  onRetryWhisper?: () => void;
  onRunSampleMultimodal?: () => void;
  onToggleAssistantTab: (tab: "coach" | "caseplan" | "evaluator" | "task") => void;
  onPassTurn?: () => void;
  /** AI room with a task: a button for the "Nhiệm vụ" tab. */
  showTaskTab?: boolean;
  /** AI room, the AI is reading aloud: stops every reading and opens the learner's turn. */
  onSkipAiReading?: () => void;
}

const DebateComposer: React.FC<DebateComposerProps> = ({
  argumentText,
  isAiGenerating = false,
  isSubmitting = false,
  isRecording = false,
  recordingState = "IDLE",
  isFinalizingTranscript = false,
  isAnalyzingMultimodal = false,
  isTranscribingWhisper = false,
  canRetryWhisper = false,
  liveInterimTranscript = "",
  recordingWarning = null,
  micLevel = 0,
  micLabel = "",
  liveFrameAnalysis = null,
  videoPreviewRef,
  overlayCanvasRef,
  hasActiveCamera = false,
  isTurnExpired = false,
  isDebateCompleted = false,
  canSpeak = true,
  cannotSpeakReason,
  activeSidebarTab = null,
  hasNewEvaluation: _hasNewEvaluation = false,
  latestScore: _latestScore = null,
  hideRecordingBanner = false,
  canReRecord = false,
  onArgumentChange,
  onSend,
  onToggleRecording,
  onReRecord,
  onRetryWhisper,
  onRunSampleMultimodal,
  onToggleAssistantTab,
  showTaskTab = false,
  onPassTurn,
  onSkipAiReading,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Auto-resize textarea smoothly up to 140px
  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      const nextHeight = Math.min(Math.max(el.scrollHeight, 36), 140);
      el.style.height = `${nextHeight}px`;
    }
  }, [argumentText]);

  const isLocked = !canSpeak || isTurnExpired || isDebateCompleted || isAiGenerating || isSubmitting;
  const isFinalizing =
    isFinalizingTranscript ||
    recordingState === "STOPPING" ||
    recordingState === "FINALIZING_TRANSCRIPT";
  const isInputLockedForRecording = isRecording || isFinalizing || recordingState === "STARTING";
  const isReviewing = recordingState === "REVIEWING" && !isLocked && !isInputLockedForRecording;
  const showCharCount = argumentText.length >= 1600;

  // Focus textarea when transitioning into REVIEWING so user can immediately review/edit
  const prevStateRef = useRef<VoiceRecordingState>(recordingState);
  useEffect(() => {
    if (prevStateRef.current !== "REVIEWING" && recordingState === "REVIEWING" && !isLocked) {
      textareaRef.current?.focus();
    }
    prevStateRef.current = recordingState;
  }, [recordingState, isLocked]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (isInputLockedForRecording) {
      // Allow scroll/navigation keys only; block all editing, clipboard shortcuts, and Enter submit
      const navKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", "Tab"]);
      if (!navKeys.has(e.key)) {
        e.preventDefault();
      }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isLocked && argumentText.trim()) {
        onSend();
      }
    }
  };

  return (
    <div className="sticky bottom-0 z-20 px-2.5 sm:px-6 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:py-2.5 bg-white/95 dark:bg-[#0A1220]/95 backdrop-blur-md border-t border-slate-200/70 dark:border-slate-800 shrink-0">
      <div className="max-w-[880px] mx-auto w-full space-y-2">
        {/* Live Multimodal Webcam + Audio Recording Banner (hidden when AiCameraPanel renders the left split) */}
        {!hideRecordingBanner && (isRecording || isFinalizing || isAnalyzingMultimodal) && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-900/95 text-white border border-blue-500/30 shadow-md">
            <div className="flex items-center gap-3">
              {/* Live Webcam Feed + Bounding Box Overlay */}
              <div
                className={`relative w-28 h-20 rounded-lg overflow-hidden bg-slate-800 border border-slate-700 shrink-0 ${
                  isRecording && hasActiveCamera ? "block" : "hidden"
                }`}
              >
                <video
                  ref={videoPreviewRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas
                  ref={overlayCanvasRef}
                  width={320}
                  height={240}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2 font-bold text-blue-400">
                  {isFinalizing ? (
                    <>
                      <Loader2 size={14} className="animate-spin text-amber-400" />
                      <span className="text-amber-300">Đang hoàn tất nhận diện giọng nói...</span>
                    </>
                  ) : isRecording ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                      <span>Đang ghi âm – Bấm Dừng ghi âm khi bạn nói xong</span>
                    </>
                  ) : (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Đang phân tích giọng nói và biểu cảm. Bạn có thể kiểm tra nội dung lập luận trước khi gửi.</span>
                    </>
                  )}
                </div>
                {isRecording && liveFrameAnalysis && !liveFrameAnalysis.face_detected && hasActiveCamera ? (
                  <p className="text-[11px] font-medium text-amber-300">
                    Không nhận diện được khuôn mặt — vui lòng di chuyển vào giữa khung hình.
                  </p>
                ) : isRecording ? (
                  <p className="text-[11px] text-slate-400">
                    {hasActiveCamera
                      ? "Hãy nhìn thẳng vào camera và trình bày lập luận rõ ràng..."
                      : "Đang thu âm giọng nói từ microphone. Bấm Dừng ghi âm khi nói xong."}
                  </p>
                ) : null}
                {isRecording && (
                  <div className="text-[11px] text-slate-200 bg-slate-800/80 border border-slate-700/70 rounded-lg px-2.5 py-1.5 max-w-xl space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-rose-400 font-bold tracking-wide">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        LIVE
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400" title={micLabel || "Microphone"}>
                        <Mic size={11} className="text-emerald-400" aria-hidden="true" />
                        <div className="w-20 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 transition-all duration-75"
                            style={{ width: `${Math.min(100, Math.max(0, micLevel))}%` }}
                          />
                        </div>
                      </div>
                    </div>
                    {liveInterimTranscript && (
                      <p className="italic text-slate-300">{liveInterimTranscript}</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onRunSampleMultimodal && !isAnalyzingMultimodal && !isFinalizing && (
                <button
                  type="button"
                  onClick={onRunSampleMultimodal}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 border border-blue-400/40 text-blue-200 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Chạy mẫu âm thanh & biểu cảm thử nghiệm (debate_audio.wav)"
                >
                  <Sparkles size={12} />
                  <span>Thử mẫu AI</span>
                </button>
              )}
              {isRecording && (
                <button
                  type="button"
                  data-testid="banner-stop-recording-btn"
                  onClick={onToggleRecording}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Square size={12} className="fill-current" />
                  <span>Dừng ghi âm</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Recording Lock / Finalizing / Review Status Strip */}
        {isInputLockedForRecording && (
          <div
            data-testid="composer-recording-lock-notice"
            className="flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/40 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200"
          >
            {isFinalizing ? (
              <>
                <Loader2 size={13} className="animate-spin shrink-0 text-amber-600" />
                <span>Đang hoàn tất nhận diện giọng nói...</span>
              </>
            ) : (
              <>
                <Lock size={13} className="shrink-0 text-amber-600" />
                <span>Ô nhập đang bị khóa trong khi ghi âm. Bạn có thể sửa nội dung sau khi dừng ghi âm.</span>
              </>
            )}
          </div>
        )}

        {recordingWarning && (
          <div
            role="alert"
            data-testid="composer-recording-warning"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200"
          >
            <span>{recordingWarning}</span>
            {canRetryWhisper && !isTranscribingWhisper && onRetryWhisper && (
              <button
                type="button"
                data-testid="retry-whisper-btn"
                onClick={onRetryWhisper}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw size={11} />
                <span>Thử lại nhận diện</span>
              </button>
            )}
          </div>
        )}

        {isReviewing && (
          <div
            data-testid="composer-review-notice"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/90 dark:bg-blue-950/40 px-3 py-1.5 text-[11px] font-medium text-blue-800 dark:text-blue-200"
          >
            <span>
              {isTranscribingWhisper
                ? "Đang chuyển giọng nói thành văn bản..."
                : isAnalyzingMultimodal
                  ? "Đang phân tích giọng nói và biểu cảm. Bạn có thể kiểm tra nội dung lập luận trước khi gửi."
                  : "Microphone đã tắt. Bạn có thể sửa lỗi chính tả, bấm Tiếp tục ghi âm hoặc Gửi lập luận."}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                data-testid="composer-continue-recording-btn"
                onClick={onToggleRecording}
                className="inline-flex items-center gap-1 font-bold text-[#0B5ED7] dark:text-blue-300 hover:underline cursor-pointer"
              >
                <Mic size={12} />
                <span>Tiếp tục ghi âm</span>
              </button>
              {canReRecord && onReRecord && (
                <button
                  type="button"
                  onClick={onReRecord}
                  className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:underline cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>Ghi âm lại từ đầu</span>
                </button>
              )}
            </div>
          </div>
        )}

        {onSkipAiReading && (
          <div
            data-testid="ai-reading-wait"
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-100/80 px-3 py-2 text-[13px] text-slate-600 dark:bg-[#0F1726] dark:text-slate-300"
          >
            <span className="inline-flex items-center gap-1.5">
              <Volume2 size={14} className="shrink-0 text-[#0B5ED7] dark:text-[#60A5FA]" aria-hidden="true" />
              Đối thủ AI đang trình bày
            </span>
            <button
              type="button"
              onClick={onSkipAiReading}
              data-testid="skip-all-ai-reading-btn"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-[#0B5ED7] transition-[background-color,transform] duration-150 hover:bg-[#EAF2FF] active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]/40 dark:text-[#60A5FA] dark:hover:bg-blue-950/40"
            >
              <SkipForward size={13} aria-hidden="true" />
              Bỏ qua phần AI đọc
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!isLocked && !isInputLockedForRecording && argumentText.trim()) {
              onSend();
            }
          }}
          className={`flex flex-col gap-1 rounded-2xl border px-3 py-2 transition-all ${
            isLocked || isInputLockedForRecording
              ? "bg-slate-100/80 dark:bg-[#0C1321] border-slate-200/80 dark:border-slate-800"
              : "bg-slate-50/90 dark:bg-[#0F1726] border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 focus-within:bg-white dark:focus-within:bg-[#0F1726] focus-within:border-[#0B5ED7] focus-within:ring-2 focus-within:ring-[#0B5ED7]/15 shadow-2xs"
          }`}
        >
          {/* Auto-expanding Multiline Input (readOnly when recording/finalizing so user can scroll & read live transcript) */}
          <label htmlFor="debate-argument-textarea" className="sr-only">
            Lập luận của bạn
          </label>
          <textarea
            id="debate-argument-textarea"
            ref={textareaRef}
            value={argumentText}
            readOnly={isInputLockedForRecording}
            aria-readonly={isInputLockedForRecording}
            onChange={(e) => {
              if (!isLocked && !isInputLockedForRecording) {
                onArgumentChange(e.target.value.slice(0, 2000));
              }
            }}
            onBeforeInput={(e) => {
              if (isInputLockedForRecording) e.preventDefault();
            }}
            onPaste={(e) => {
              if (isInputLockedForRecording) e.preventDefault();
            }}
            onCut={(e) => {
              if (isInputLockedForRecording) e.preventDefault();
            }}
            onDrop={(e) => {
              if (isInputLockedForRecording) e.preventDefault();
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              isInputLockedForRecording
                ? isFinalizing
                  ? "Đang hoàn tất nhận diện giọng nói..."
                  : "Đang ghi âm... Transcript sẽ hiển thị tại đây."
                : isLocked
                  ? cannotSpeakReason ||
                    (isTurnExpired
                      ? "Đã hết thời gian phát biểu (00:00)."
                      : "Đang chờ lượt phát biểu...")
                  : isReviewing
                    ? "Kiểm tra và chỉnh sửa nội dung lập luận, sau đó bấm Gửi lập luận..."
                    : "Nhập lập luận của bạn... (Enter để gửi, Shift+Enter xuống dòng)"
            }
            disabled={isLocked}
            rows={1}
            className="w-full min-w-0 text-base sm:text-[15px] leading-[1.5] bg-transparent outline-none resize-none text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500 max-h-[140px] min-h-[36px] py-1 px-0.5 disabled:cursor-not-allowed read-only:cursor-default"
          />

          {/* Bottom Toolbar: Assistant tabs on left, Mic / Pass / Send on right */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-0.5 shrink-0">
              {showTaskTab && (
                <button
                  type="button"
                  onClick={() => onToggleAssistantTab("task")}
                  aria-label="Nhiệm vụ của bạn"
                  aria-pressed={activeSidebarTab === "task"}
                  title="Nhiệm vụ của bạn"
                  className={`p-1.5 rounded-xl transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30 ${
                    activeSidebarTab === "task"
                      ? "bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0B5ED7] dark:text-[#60A5FA]"
                      : "text-slate-500 hover:text-[#0B5ED7] dark:text-slate-400 dark:hover:text-[#60A5FA] hover:bg-slate-200/60 dark:hover:bg-slate-800"
                  }`}
                >
                  <Target size={17} />
                </button>
              )}
              {/* AI Hints */}
              <button
                type="button"
                onClick={() => onToggleAssistantTab("coach")}
                aria-label="Gợi ý phản biện AI"
                title="Gợi ý phản biện AI"
                className={`p-1.5 rounded-xl transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30 ${
                  activeSidebarTab === "coach"
                    ? "bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0B5ED7] dark:text-[#60A5FA]"
                    : "text-slate-500 hover:text-[#0B5ED7] dark:text-slate-400 dark:hover:text-[#60A5FA] hover:bg-slate-200/60 dark:hover:bg-slate-800"
                }`}
              >
                <Lightbulb size={17} />
              </button>

              {/* Case Plan */}
              <button
                type="button"
                onClick={() => onToggleAssistantTab("caseplan")}
                aria-label="Kế hoạch lập luận"
                title="Kế hoạch lập luận"
                className={`p-1.5 rounded-xl transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30 ${
                  activeSidebarTab === "caseplan"
                    ? "bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0B5ED7] dark:text-[#60A5FA]"
                    : "text-slate-500 hover:text-[#0B5ED7] dark:text-slate-400 dark:hover:text-[#60A5FA] hover:bg-slate-200/60 dark:hover:bg-slate-800"
                }`}
              >
                <BookOpen size={17} />
              </button>
            </div>

            {/* Right Controls: Character Count + Mic/Stop + Pass + Send Button */}
            <div className="flex items-center gap-1.5 shrink-0">
              {showCharCount && (
                <span
                  className={`text-[11px] font-mono px-1 ${
                    argumentText.length >= 1900
                      ? "text-rose-500 font-semibold"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {argumentText.length}/2000
                </span>
              )}

              {/* Microphone Start / Continue / Stop Recording */}
              <button
                type="button"
                data-testid={isRecording ? "stop-recording-btn" : undefined}
                onClick={onToggleRecording}
                disabled={isLocked || isFinalizing || recordingState === "STARTING"}
                aria-label={
                  isRecording
                    ? "Dừng ghi âm"
                    : isReviewing || argumentText.trim()
                      ? "Tiếp tục ghi âm"
                      : "Ghi âm giọng nói & phân tích biểu cảm"
                }
                title={
                  isRecording
                    ? "Dừng ghi âm để kiểm tra và chỉnh sửa nội dung"
                    : isReviewing || argumentText.trim()
                      ? "Tiếp tục ghi âm và nối vào nội dung hiện tại"
                      : "Bắt đầu ghi âm giọng nói & phân tích biểu cảm"
                }
                className={`px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30 flex items-center gap-1.5 text-xs font-bold ${
                  isRecording
                    ? "bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
                    : isFinalizing
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                      : "text-slate-600 hover:text-[#0B5ED7] dark:text-slate-300 dark:hover:text-[#60A5FA] hover:bg-slate-200/60 dark:hover:bg-slate-800"
                }`}
              >
                {isFinalizing ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : isRecording ? (
                  <>
                    <Square size={13} className="fill-current" />
                    <span>Dừng ghi âm</span>
                  </>
                ) : (
                  <>
                    <Mic size={16} />
                    <Video size={14} className="hidden sm:inline opacity-70" />
                  </>
                )}
              </button>

              {/* Optional Pass Turn Button */}
              {onPassTurn && (
                <button
                  type="button"
                  onClick={onPassTurn}
                  disabled={isLocked || isInputLockedForRecording}
                  aria-label="Bỏ lượt"
                  title="Bỏ qua lượt này và chuyển lượt cho đối thủ"
                  className="px-2.5 py-1.5 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-850 transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  Bỏ lượt
                </button>
              )}

              {/* Visually Emphasized Send Button — ALWAYS locked while recording or finalizing STT */}
              <button
                type="submit"
                disabled={isLocked || isInputLockedForRecording || !argumentText.trim()}
                aria-label="Gửi lập luận"
                title={
                  isInputLockedForRecording
                    ? "Vui lòng dừng ghi âm trước khi gửi lập luận"
                    : "Gửi lập luận (Enter)"
                }
                className="w-9 h-9 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white inline-flex items-center justify-center transition-all shadow-xs disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/40"
              >
                {isAiGenerating || isSubmitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Send size={16} />
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DebateComposer;
