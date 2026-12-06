import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock, LogIn, Loader2, RefreshCw, Trophy, WifiOff, XCircle } from "lucide-react";
import type { ParticipantDto } from "../../../types/debate.types";
import { formatMinutesSeconds } from "../../../utils/debatePreparation";

interface AbandonmentStatusBannerProps {
  isPaused: boolean;
  abandonmentType?: string | null;
  abandonmentDeadlineUtc?: string | null;
  abandonmentTargetSide?: string | null;
  completionReason?: string | null;
  winnerSide?: string | null;
  endReason?: string | null;
  mySide?: "pro" | "con" | null;
  serverClockOffsetMs?: number;
  participants: ParticipantDto[];
  canRejoin?: boolean;
  isRejoining?: boolean;
  onRejoin?: () => void;
}

const AbandonmentStatusBanner: React.FC<AbandonmentStatusBannerProps> = ({
  isPaused,
  abandonmentType,
  abandonmentDeadlineUtc,
  completionReason,
  winnerSide,
  endReason,
  mySide,
  serverClockOffsetMs = 0,
  participants,
  canRejoin = false,
  isRejoining = false,
  onRejoin,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!abandonmentDeadlineUtc || completionReason === "Forfeit" || completionReason === "CancelledDueToAbandonment") {
      setSecondsLeft(null);
      return;
    }

    const compute = () => {
      const deadlineMs = Date.parse(abandonmentDeadlineUtc);
      if (Number.isNaN(deadlineMs)) {
        setSecondsLeft(null);
        return;
      }
      const serverNowMs = Date.now() + serverClockOffsetMs;
      setSecondsLeft(Math.max(0, Math.ceil((deadlineMs - serverNowMs) / 1000)));
    };

    compute();
    const timer = window.setInterval(compute, 500);
    return () => window.clearInterval(timer);
  }, [abandonmentDeadlineUtc, serverClockOffsetMs, completionReason]);

  // Terminal abandonment outcomes
  if (completionReason === "CancelledDueToAbandonment") {
    return (
      <div
        data-testid="abandonment-cancelled-banner"
        role="status"
        className="mx-3 sm:mx-4 mt-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900/90 px-3.5 py-2.5 flex items-center gap-3"
      >
        <XCircle size={18} className="shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
            Trận đấu đã bị hủy do có người chơi rời trận hoặc mất kết nối quá thời gian chờ.
          </p>
          {endReason && (
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{endReason}</p>
          )}
        </div>
      </div>
    );
  }

  if (completionReason === "Forfeit") {
    const normalizedMySide = mySide ? mySide.toUpperCase() : null;
    const normalizedWinner = winnerSide ? winnerSide.toUpperCase() : null;
    const didMySideWin = Boolean(normalizedMySide && normalizedWinner && normalizedMySide === normalizedWinner);
    const headline = didMySideWin
      ? "Đối thủ đã bị xử thua do bỏ trận."
      : normalizedMySide
        ? "Phe của bạn đã bị xử thua do có người chơi rời trận."
        : `Trận đấu kết thúc do xử thua (Phe ${normalizedWinner ?? "—"} thắng).`;

    return (
      <div
        data-testid="abandonment-forfeit-banner"
        role="status"
        className={`mx-3 sm:mx-4 mt-1.5 rounded-xl border px-3.5 py-2.5 flex items-center gap-3 ${
          didMySideWin
            ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50"
            : "border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50"
        }`}
      >
        <Trophy
          size={18}
          className={`shrink-0 ${didMySideWin ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className={`text-xs font-bold ${didMySideWin ? "text-emerald-900 dark:text-emerald-100" : "text-rose-900 dark:text-rose-100"}`}>
            {headline}
          </p>
          {endReason && (
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{endReason}</p>
          )}
        </div>
      </div>
    );
  }

  const absentPlayers = participants.filter(
    (p) => !p.isAI && (p.connectionStatus === "Disconnected" || p.connectionStatus === "LeftMatch" || p.connectionStatus === "Reconnecting")
  );

  if (!isPaused && (!abandonmentType || abandonmentType === "None") && absentPlayers.length === 0) {
    return null;
  }

  const hasUnexpected = absentPlayers.some((p) => p.disconnectReason === "UnexpectedDisconnect" || p.connectionStatus === "Disconnected");
  const isBothSides = abandonmentType === "BothSidesAbsent";
  const isWholeTeam = abandonmentType === "WholeTeamAbsent";

  const bannerMessage = isBothSides
    ? "Cả hai phe đều có người chơi vắng mặt. Trận đấu sẽ bị hủy nếu không quay lại kịp."
    : hasUnexpected
      ? "Có người chơi bị mất kết nối mạng. Đã cộng thêm thời gian chờ kết nối lại."
      : isWholeTeam
        ? "Cả đội đang vắng mặt. Đang chờ người chơi quay lại."
        : "Có người chơi đã rời trận đấu. Đang chờ người chơi quay lại.";

  const isUrgent = secondsLeft != null && secondsLeft <= 15;

  return (
    <div
      data-testid="abandonment-status-banner"
      role="status"
      aria-live="polite"
      className="mx-3 sm:mx-4 mt-1.5 rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/95 dark:bg-amber-950/50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-sm"
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          {hasUnexpected ? (
            <WifiOff size={15} className="shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          ) : (
            <AlertTriangle size={15} className="shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          )}
          <p className="text-xs font-bold text-amber-950 dark:text-amber-100">{bannerMessage}</p>
        </div>

        {absentPlayers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {absentPlayers.map((p) => {
              const sideLabel = Number(p.side) === 1 ? "PRO" : "CON";
              const statusLabel =
                p.connectionStatus === "Disconnected"
                  ? "Mất kết nối"
                  : p.connectionStatus === "Reconnecting"
                    ? "Đang kết nối lại"
                    : "Đã rời trận";
              return (
                <span
                  key={p.participantId}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-semibold text-slate-800 dark:text-slate-100"
                >
                  {p.avatarUrl ? (
                    <img src={p.avatarUrl} alt="" className="w-4 h-4 rounded-full object-cover" />
                  ) : null}
                  <span>{p.speakerName}</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">({sideLabel})</span>
                  <span
                    className={`rounded-full px-1.5 py-px text-[10px] font-bold ${
                      p.connectionStatus === "Disconnected"
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                        : p.connectionStatus === "Reconnecting"
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                          : "bg-amber-200/80 text-amber-900 dark:bg-amber-900 dark:text-amber-200"
                    }`}
                  >
                    {p.connectionStatus === "Reconnecting" && (
                      <RefreshCw size={9} className="inline mr-0.5 animate-spin" aria-hidden="true" />
                    )}
                    {statusLabel}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {canRejoin && onRejoin && (
          <button
            type="button"
            data-testid="rejoin-match-btn"
            disabled={isRejoining}
            onClick={onRejoin}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
          >
            {isRejoining ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <LogIn size={13} aria-hidden="true" />}
            <span>Quay lại trận đấu</span>
          </button>
        )}

        {secondsLeft !== null && (
          <div
            data-testid="abandonment-countdown"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono font-black text-sm tabular-nums ${
              isUrgent
                ? "border-rose-400 bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 animate-pulse"
                : "border-amber-300 dark:border-amber-700 bg-white/90 dark:bg-slate-900/80 text-amber-900 dark:text-amber-200"
            }`}
          >
            <Clock size={13} aria-hidden="true" />
            <span>{formatMinutesSeconds(secondsLeft)}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default AbandonmentStatusBanner;

