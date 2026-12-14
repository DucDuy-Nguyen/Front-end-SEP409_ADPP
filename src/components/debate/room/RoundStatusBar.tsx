import React, { useEffect, useState } from "react";
import { Bot, Check, Hourglass, Loader2, Mic, NotebookPen, Play, SkipForward } from "lucide-react";
import { formatMinutesSeconds } from "../../../utils/debatePreparation";
import { durationText } from "../../../utils/matchTiming";

export type RoundClockMode = "prep" | "turn" | "ai";

export const MY_PREPARATION_TEXT = "Bạn có 1 phút chuẩn bị để phản hồi lập luận vừa nghe";
export const MY_FIRST_PREPARATION_TEXT = "Bạn có 1 phút chuẩn bị trước lượt nói";
export const OPPONENT_PREPARING_TEXT = "Đối thủ đang chuẩn bị";

/**
 * What the preparation line says: to the one about to speak, to the other side, or to a viewer.
 * `prepSeconds` is the BE's preparationSeconds (a competition sets its own; unknown = the old 1 minute).
 */
export function preparationText(
  prepIsMine: boolean | null | undefined,
  prepSide: string | null | undefined,
  afterASpeech: boolean,
  prepSeconds?: number | null
): string {
  if (prepIsMine === true) {
    if (prepSeconds == null || prepSeconds <= 0) return afterASpeech ? MY_PREPARATION_TEXT : MY_FIRST_PREPARATION_TEXT;
    const d = durationText(prepSeconds);
    return afterASpeech ? `Bạn có ${d} chuẩn bị để phản hồi lập luận vừa nghe` : `Bạn có ${d} chuẩn bị trước lượt nói`;
  }
  if (prepIsMine === false) return OPPONENT_PREPARING_TEXT;
  return prepSide ? `${prepSide} đang chuẩn bị` : "Thời gian chuẩn bị";
}
export type RoundClockTone = "prep" | "ok" | "warn" | "danger" | "idle";

/** Which clock is shown (there is only one) and the colour of the countdown clock. Pure, for tests. */
export function roundClockTone(mode: RoundClockMode, secondsRemaining: number, expired: boolean): RoundClockTone {
  if (mode === "ai") return "idle";
  if (expired || secondsRemaining <= 15) return "danger";
  if (mode === "prep") return "prep";
  if (secondsRemaining < 30) return "warn";
  return "ok";
}

const TONE_CLASS: Record<RoundClockTone, string> = {
  prep: "text-blue-600 dark:text-blue-400",
  ok: "text-[#0B5ED7] dark:text-[#60A5FA]",
  warn: "text-amber-600 dark:text-amber-400",
  danger: "text-rose-600 dark:text-rose-400",
  idle: "text-slate-400 dark:text-slate-500",
};

interface RoundStatusBarProps {
  round: number;
  totalRounds: number;
  roundLabel: string;
  /** A preparation minute is running (before every human turn). */
  isPreparing: boolean;
  /** Length of this preparation (BE preparationSeconds): the progress bar runs over it. 0/unknown = no bar. */
  prepTotalSeconds?: number | null;
  /** The side that prepares now (and then speaks). */
  prepSide?: "PRO" | "CON" | null;
  /** The minute is mine (true), the other side's (false), or I only watch (null). */
  prepIsMine?: boolean | null;
  /** Someone has already spoken: the speaker prepares a reply to it. */
  afterASpeech?: boolean;
  /** The preparation clock reached 00:00 and the room loads the next round. */
  isPrepStarting: boolean;
  prepSecondsLeft: number;
  secondsRemaining: number;
  /** The AI is writing a speech (its turn, or its opening being recorded). */
  isAiWriting: boolean;
  /** The AI is reading its speech aloud, or the room waits for it to finish before the minute starts. */
  isAiPresenting: boolean;
  canSpeak: boolean;
  isExpired: boolean;
  isCompleted: boolean;
  isWaitingForOpponent: boolean;
  canSkipPreparation: boolean;
  isSkippingPreparation: boolean;
  onSkipPreparation: () => void;
  /** P2P mutual ready button during preparation: starts round early once all human debaters click ready. */
  p2pPreparationReady?: {
    isReady: boolean;
    isSubmitting: boolean;
    readyCount: number;
    totalCount: number;
    /** true on initial prep before Round 1 (both sides ready); false on subsequent turns (only next speaker ready). */
    requiresBothSides?: boolean;
    /** When requiresBothSides is false, whether the current user is the next speaker who can click Ready. */
    canClickReady?: boolean;
    /** Optional custom label shown when canClickReady is false (e.g. waiting for teammate vs opponent). */
    waitingLabel?: string;
    onReady: () => void;
  };
  /** The part the AI is reading right now (null: nothing is being read): the skip button names it. */
  readingPartName: string | null;
  onSkipReading: () => void;
  /** The round whose start was just announced: the bar glows for a second. */
  announcedRound: { round: number; label: string } | null;
  /** The notes button (debaters only): `undefined` = no button (a judge or a spectator has no notes). */
  notes?: { open: boolean; hasNotes: boolean; onToggle: () => void };
}

/**
 * One place for the state of the debate: the round and its steps on the left, a single big clock on the right (the
 * preparation minute, the learner's turn, or "—" while the AI writes or reads) and the button that fits the moment.
 */
const RoundStatusBar: React.FC<RoundStatusBarProps> = ({
  round,
  totalRounds,
  roundLabel,
  isPreparing,
  prepTotalSeconds = null,
  prepSide = null,
  prepIsMine = null,
  afterASpeech = false,
  isPrepStarting,
  prepSecondsLeft,
  secondsRemaining,
  isAiWriting,
  isAiPresenting,
  canSpeak,
  isExpired,
  isCompleted,
  isWaitingForOpponent,
  canSkipPreparation,
  isSkippingPreparation,
  onSkipPreparation,
  p2pPreparationReady,
  readingPartName,
  onSkipReading,
  announcedRound,
  notes,
}) => {
  // A new round was announced: glow for about a second (the text itself is read out through the live region)
  const [glow, setGlow] = useState(false);
  const announcedKey = announcedRound ? announcedRound.round : null;
  useEffect(() => {
    if (announcedKey === null) return;
    setGlow(true);
    const timer = setTimeout(() => setGlow(false), 1000);
    return () => clearTimeout(timer);
  }, [announcedKey]);

  const aiBusy = isAiWriting || isAiPresenting || readingPartName !== null;
  const mode: RoundClockMode = aiBusy && !isCompleted ? "ai" : isPreparing ? "prep" : "turn";
  const activeSeconds = mode === "prep" ? prepSecondsLeft : secondsRemaining;
  const tone: RoundClockTone = isCompleted ? "idle" : roundClockTone(mode, activeSeconds, mode === "turn" && isExpired);
  const isUrgent = !isCompleted && tone === "danger";

  const statusText = isCompleted
    ? "Đã hoàn thành 3 vòng"
    : isAiWriting
    ? "Đối thủ AI đang soạn…"
    : aiBusy
    ? "Đối thủ AI đang trình bày"
    : isPreparing
    ? preparationText(prepIsMine, prepSide, afterASpeech, prepTotalSeconds)
    : isExpired
    ? "Đã hết thời gian phát biểu"
    : canSpeak
    ? "Lượt của bạn"
    : isWaitingForOpponent
    ? "Đang chờ lượt đối thủ"
    : "Đang diễn ra";

  // One clock: "Chuẩn bị · PRO" counting down the minute, then "Đang nói" counting the turn from its start
  const clockLabel = mode === "prep" ? (prepSide ? `Chuẩn bị · ${prepSide}` : "Chuẩn bị") : mode === "turn" ? "Đang nói" : "AI";
  const clockTestId = mode === "prep" ? "preparation-countdown" : mode === "turn" ? "debate-countdown-timer" : "ai-waiting-clock";
  const showSkipPreparation = isPreparing && canSkipPreparation && !aiBusy;

  return (
    <div
      data-testid="round-status-bar"
      data-glow={glow ? "true" : "false"}
      className={`shrink-0 mx-3 sm:mx-4 mt-1.5 rounded-xl border px-3 py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-all duration-500 ${
        glow
          ? "border-[#0B5ED7] bg-blue-50 dark:bg-blue-950/40 shadow-md ring-4 ring-[#0B5ED7]/30"
          : "border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1220]"
      }`}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span data-testid="round-label" className="text-xs font-bold text-slate-800 dark:text-slate-100">
            Vòng {round}/{totalRounds} · {roundLabel}
          </span>
          <ol aria-label="Các vòng" className="flex items-center gap-1" data-testid="round-steps">
            {Array.from({ length: totalRounds }, (_, i) => i + 1).map((step) => (
              <li
                key={step}
                aria-current={step === round ? "step" : undefined}
                className={`h-4 w-4 rounded-full text-[10px] font-bold flex items-center justify-center ${
                  step === round
                    ? "bg-[#0B5ED7] text-white"
                    : step < round
                    ? "bg-blue-100 text-[#0B5ED7] dark:bg-blue-900/50 dark:text-blue-300"
                    : "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300"
                }`}
              >
                {step}
              </li>
            ))}
          </ol>
        </div>
        <p
          aria-live="polite"
          data-testid="round-status-text"
          className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1"
        >
          {isAiWriting ? (
            <Loader2 size={11} className="animate-spin text-[#0B5ED7]" aria-hidden="true" />
          ) : aiBusy ? (
            <Bot size={11} aria-hidden="true" />
          ) : isPreparing ? (
            <Hourglass size={11} aria-hidden="true" />
          ) : canSpeak ? (
            <Mic size={11} aria-hidden="true" />
          ) : null}
          <span data-testid={isPreparing && aiBusy ? "preparation-ai-presenting" : undefined}>{statusText}</span>
        </p>
        {/* The announcement of a new round, for screen readers and for tests; it has no box of its own */}
        <span aria-live="polite" className="sr-only">
          {announcedRound ? (
            <span data-testid="round-banner">{`Vòng ${announcedRound.round} – ${announcedRound.label}`}</span>
          ) : null}
        </span>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
        {notes && (
          <button
            type="button"
            data-testid="notes-toggle-btn"
            aria-label="Ghi chú (Alt+N)"
            aria-pressed={notes.open}
            title="Ghi chú (Alt+N)"
            onClick={notes.onToggle}
            className={`relative inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30 ${
              notes.open
                ? "bg-[#EAF2FF] dark:bg-blue-950/40 border-[#0B5ED7]/40 text-[#0B5ED7] dark:text-blue-400"
                : "border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <NotebookPen size={12} aria-hidden="true" />
            Ghi chú
            {!notes.open && notes.hasNotes && (
              <span
                data-testid="notes-dot"
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-[#0B1220]"
              />
            )}
          </button>
        )}
        {readingPartName && (
          <button
            type="button"
            onClick={onSkipReading}
            data-testid="skip-ai-reading-btn"
            title="Bạn đã đọc xong phần này: bỏ qua phần đọc to"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#0B5ED7] bg-[#EAF2FF] hover:bg-[#DBEAFE] dark:bg-blue-950/30 dark:text-blue-400 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30"
          >
            <SkipForward size={12} aria-hidden="true" />
            {`Bỏ qua phần ${readingPartName}`}
          </button>
        )}
        {showSkipPreparation && (
          <button
            type="button"
            data-testid="skip-preparation-btn"
            disabled={isSkippingPreparation || isPrepStarting}
            onClick={onSkipPreparation}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] disabled:opacity-60 disabled:cursor-not-allowed text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
          >
            {isSkippingPreparation ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <Play size={12} aria-hidden="true" />
            )}
            <span>Bắt đầu ngay</span>
          </button>
        )}
        {isPreparing && !showSkipPreparation && p2pPreparationReady && (
          p2pPreparationReady.requiresBothSides === false && p2pPreparationReady.canClickReady === false ? (
            <span
              data-testid="p2p-preparation-waiting-opponent"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
            >
              <span>{p2pPreparationReady.waitingLabel || "Đang chờ đối thủ sẵn sàng..."}</span>
            </span>
          ) : (
            <button
              type="button"
              data-testid="p2p-preparation-ready-btn"
              disabled={p2pPreparationReady.isReady || p2pPreparationReady.isSubmitting || isPrepStarting}
              onClick={p2pPreparationReady.onReady}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-xs transition-colors ${
                p2pPreparationReady.isReady
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 cursor-default"
                  : "bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white cursor-pointer"
              }`}
            >
              {p2pPreparationReady.isSubmitting ? (
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              ) : (
                <Check size={12} aria-hidden="true" />
              )}
              <span>
                {p2pPreparationReady.requiresBothSides === false
                  ? (p2pPreparationReady.isReady ? "Đang vào lượt..." : "Sẵn sàng nói ngay")
                  : p2pPreparationReady.isReady
                    ? `Đã sẵn sàng (${p2pPreparationReady.readyCount}/${p2pPreparationReady.totalCount})`
                    : `Sẵn sàng (${p2pPreparationReady.readyCount}/${p2pPreparationReady.totalCount})`}
              </span>
            </button>
          )
        )}

        <div className="text-right pl-1">
          <p
            data-testid="round-clock-label"
            className={`text-[9px] font-bold uppercase tracking-wide leading-tight ${
              isUrgent ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {clockLabel}
          </p>
          <div
            data-testid={clockTestId}
            data-tone={tone}
            role="timer"
            aria-label={
              mode === "prep" ? "Thời gian chuẩn bị còn lại" : mode === "turn" ? "Thời gian còn lại của lượt phát biểu" : "Đồng hồ tạm dừng: AI đang trình bày"
            }
            className={`font-mono font-black tabular-nums text-lg sm:text-xl leading-none ${TONE_CLASS[tone]} ${
              isUrgent ? "animate-pulse" : ""
            }`}
          >
            {mode === "ai" ? (
              <span className="inline-flex items-center gap-1">
                <Bot size={16} aria-hidden="true" />
                <span>—</span>
              </span>
            ) : mode === "prep" ? (
              isPrepStarting ? (
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              ) : (
                formatMinutesSeconds(prepSecondsLeft)
              )
            ) : (
              formatMinutesSeconds(Math.max(0, secondsRemaining))
            )}
          </div>
          {mode === "prep" && !isPrepStarting && prepTotalSeconds != null && prepTotalSeconds > 0 && (
            <div
              data-testid="preparation-progress"
              role="progressbar"
              aria-label="Tiến độ thời gian chuẩn bị"
              aria-valuemin={0}
              aria-valuemax={prepTotalSeconds}
              aria-valuenow={Math.min(prepTotalSeconds, Math.max(0, prepSecondsLeft))}
              className="ml-auto mt-1 h-1 w-16 overflow-hidden rounded-full bg-slate-200 sm:w-20 dark:bg-slate-700"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-1000 ease-linear motion-reduce:transition-none ${
                  isUrgent ? "bg-rose-600 dark:bg-rose-400 animate-pulse" : "bg-blue-600 dark:bg-blue-400"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, (prepSecondsLeft / prepTotalSeconds) * 100))}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RoundStatusBar;
