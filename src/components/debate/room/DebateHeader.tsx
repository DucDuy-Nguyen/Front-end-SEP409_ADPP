import React from "react";
import { ArrowLeft, Loader2, AlertTriangle, CheckCircle2, Mic, LogOut, BookOpen } from "lucide-react";
import { DebateRoomMode, DebateRoleInRoom } from "../../../types";
import { AiDifficultyBadge } from "../AiDifficulty";

export interface DebateHeaderProps {
  motionText: string;
  /** The session's `difficulty` (AI practice only); no badge when null or unknown. */
  difficulty?: string | null;
  mode: DebateRoomMode;
  userRoleInRoom?: DebateRoleInRoom;
  debaterSide: "pro" | "con";
  /** The seconds left of the learner's turn: only decides the "time is up" badge (the clock itself is in RoundStatusBar). */
  secondsRemaining: number;
  canSpeak?: boolean;
  isTurnExpired?: boolean;
  isAiGenerating?: boolean;
  isSubmitting?: boolean;
  isWaitingForOpponent?: boolean;
  isEvaluating?: boolean;
  isDebateCompleted?: boolean;
  canSubmitDebate?: boolean;
  onExit: () => void;
  onSubmitDebate: () => void;
  /** Opens the pre-match briefing again; no button when absent (spectators, judges). */
  onOpenGuide?: () => void;
}

const DebateHeader: React.FC<DebateHeaderProps> = ({
  motionText,
  difficulty,
  mode,
  userRoleInRoom = "Debater",
  debaterSide,
  secondsRemaining,
  canSpeak = false,
  isTurnExpired = false,
  isAiGenerating = false,
  isSubmitting = false,
  isWaitingForOpponent = false,
  isEvaluating = false,
  isDebateCompleted = false,
  canSubmitDebate = false,
  onExit,
  onSubmitDebate,
  onOpenGuide,
}) => {
  const userSideLabel = debaterSide === "pro" ? "Ủng hộ (PRO)" : "Phản đối (CON)";
  const opponentSideLabel = debaterSide === "pro" ? "Phản đối (CON)" : "Ủng hộ (PRO)";
  const opponentLabel = mode === "ai" ? "AI" : "Đối thủ";

  const isOpponentActive = isAiGenerating || isSubmitting || isWaitingForOpponent;
  const isZeroOrExpired =
    !isDebateCompleted &&
    (isTurnExpired || (secondsRemaining <= 0 && !isOpponentActive));

  const renderTurnStatusBadge = () => {
    if (isDebateCompleted) {
      return (
        <span
          data-testid="turn-status-indicator"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-[#0B5ED7] dark:text-[#60A5FA] border border-[#0B5ED7]/25"
        >
          <CheckCircle2 size={11} />
          <span>Đã hoàn thành 3 vòng</span>
        </span>
      );
    }

    if (isAiGenerating) {
      return (
        <span
          data-testid="turn-status-indicator"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
        >
          <Loader2 size={11} className="animate-spin text-[#0B5ED7]" />
          <span>Đối thủ AI đang phản hồi...</span>
        </span>
      );
    }

    if (isSubmitting) {
      return (
        <span
          data-testid="turn-status-indicator"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
        >
          <Loader2 size={11} className="animate-spin text-[#0B5ED7]" />
          <span>Đang gửi lập luận...</span>
        </span>
      );
    }

    if (isWaitingForOpponent) {
      return (
        <span
          data-testid="turn-status-indicator"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50"
        >
          <span>Đang chờ lượt đối thủ</span>
        </span>
      );
    }

    if (isZeroOrExpired) {
      return (
        <span
          data-testid="turn-status-indicator"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60"
        >
          <AlertTriangle size={11} />
          <span>Đã hết thời gian phát biểu</span>
        </span>
      );
    }

    if (canSpeak) {
      return (
        <span
          data-testid="turn-status-indicator"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0B5ED7] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-blue-800/60"
        >
          <Mic size={11} />
          <span>Đến lượt bạn phát biểu</span>
        </span>
      );
    }

    return null;
  };

  return (
    <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#0B1220]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-5 py-2.5 shrink-0">
      <div className="max-w-[920px] mx-auto flex items-center justify-between gap-3">
        {/* Left: Back Button + Topic + Side vs Side + Active Turn Status */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            aria-label="Rời phòng tranh biện"
            title="Rời phòng tranh biện"
            className="p-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h1
                className="min-w-0 font-semibold text-sm sm:text-[15px] text-slate-900 dark:text-[#F8FAFC] truncate leading-tight"
                title={motionText}
              >
                {motionText}
              </h1>
              {mode === "ai" && <AiDifficultyBadge difficulty={difficulty} className="shrink-0" />}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
              <span className="font-medium text-[#0B5ED7] dark:text-[#60A5FA]">
                Bạn: {userSideLabel}
              </span>
              <span className="text-slate-300 dark:text-slate-600">vs</span>
              <span>
                {opponentLabel}: {opponentSideLabel}
              </span>

              <span className="hidden sm:inline text-slate-300 dark:text-slate-600">•</span>
              {renderTurnStatusBadge()}
            </div>
          </div>
        </div>

        {/* Right: Leave Room + Submit Action */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {onOpenGuide && (
            <button
              type="button"
              data-testid="header-open-guide-btn"
              onClick={onOpenGuide}
              aria-label="Xem hướng dẫn trận đấu"
              title="Xem hướng dẫn trận đấu"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-canvas-secondary px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-label-secondary transition-colors duration-(--t-fast) hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
            >
              <BookOpen size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Hướng dẫn</span>
            </button>
          )}
          <button
            type="button"
            data-testid="header-leave-room-btn"
            onClick={onExit}
            className="px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border border-rose-200 dark:border-rose-800/70 bg-rose-50/80 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 transition-colors cursor-pointer inline-flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
          >
            <LogOut size={14} />
            <span>Rời phòng</span>
          </button>

          {(isDebateCompleted || userRoleInRoom === "Judge") && (
            <button
              type="button"
              data-testid="header-submit-debate-btn"
              onClick={onSubmitDebate}
              disabled={
                isEvaluating ||
                isSubmitting ||
                (!isDebateCompleted && !canSubmitDebate && userRoleInRoom !== "Judge")
              }
              className={`px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/40 disabled:opacity-50 disabled:cursor-not-allowed ${
                (isDebateCompleted || canSubmitDebate)
                  ? "bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white shadow-xs"
                  : "bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-[#0B5ED7] dark:text-[#60A5FA] border border-[#0B5ED7]/25"
              }`}
            >
              {isEvaluating && <Loader2 size={13} className="animate-spin" />}
              <span>
                {isEvaluating
                  ? "Đang chấm..."
                  : userRoleInRoom === "Judge"
                  ? "Chấm điểm"
                  : "Nộp bài"}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default DebateHeader;
