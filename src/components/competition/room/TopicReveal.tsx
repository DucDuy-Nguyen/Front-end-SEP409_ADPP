import React from "react";
import { Hourglass, Megaphone, Sparkles } from "lucide-react";

/** Under this many seconds of preparation the room warns "Chuẩn bị bắt đầu". */
export const PREP_FINAL_SECONDS = 10;

/** "04:59" from whole seconds (never negative). */
export const prepClock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Competition room before the reveal: the topic stays hidden until every player is ready. */
export const HiddenTopicNotice: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div
    data-testid="hidden-topic-notice"
    className={`flex items-start gap-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4) ${className}`}
  >
    <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/12 text-accent">
      <Sparkles size={18} aria-hidden="true" />
    </span>
    <div className="min-w-0 space-y-0.5">
      <p className="text-(length:--text-body) font-semibold text-label">Đề sẽ được công bố khi tất cả thí sinh sẵn sàng</p>
      <p className="text-(length:--text-callout) text-label-secondary">
        Khi mọi người bấm “Sẵn sàng”, đề hiện ra và thời gian chuẩn bị bắt đầu ngay.
      </p>
    </div>
  </div>
);

interface RevealProps {
  motion: string;
  /** Seconds left before turn 1 (from the server clock). */
  secondsLeft: number;
  /** Play the reveal (only when it happened while the room was open). */
  animate: boolean;
}

/** The topic just revealed, rendered as a compact strip so it never pushes the camera or chat off-screen. */
export const TopicRevealCard: React.FC<RevealProps> = ({ motion, secondsLeft, animate }) => (
  <section
    data-testid="topic-reveal-card"
    aria-labelledby="topic-reveal-title"
    className="mx-3 sm:mx-5 mt-2 shrink-0 rounded-xl bg-elevated px-4 py-2.5 shadow-ap-sm ring-1 ring-accent/20"
  >
    <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-3">
      <div className={`min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 ${animate ? "animate-adpp-topic-reveal" : ""}`}>
        <p id="topic-reveal-title" className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-accent">
          <Megaphone size={12} aria-hidden="true" /> Đề đã được công bố:
        </p>
        <p data-testid="revealed-motion" className="min-w-0 text-sm sm:text-[15px] font-bold leading-snug text-label">
          {motion}
        </p>
      </div>
      <div
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-canvas-secondary px-3 py-1"
        role="timer"
        aria-label={`Thời gian chuẩn bị còn ${prepClock(secondsLeft)}`}
      >
        <Hourglass size={12} className="text-label-secondary" aria-hidden="true" />
        <span className="text-[11px] font-medium text-label-secondary">Chuẩn bị</span>
        <span data-testid="prep-clock" className="font-mono text-xs font-bold tabular-nums text-label">
          {prepClock(secondsLeft)}
        </span>
      </div>
    </div>
  </section>
);

/** The last seconds before turn 1: "Chuẩn bị bắt đầu" counting 10…1, read out at once by screen readers. */
export const PrepStartingBanner: React.FC<{ secondsLeft: number }> = ({ secondsLeft }) => {
  const n = Math.max(1, Math.ceil(secondsLeft));
  return (
    <div
      data-testid="prep-starting-banner"
      role="alert"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 top-(--s-6) z-50 flex justify-center px-(--s-4)"
    >
      <div className="pointer-events-auto flex items-center gap-(--s-3) rounded-ap-pill bg-elevated/90 py-(--s-2) pl-(--s-2) pr-(--s-5) shadow-ap-lg ring-1 ring-separator backdrop-blur-xl animate-adpp-fade-up">
        <span
          key={n}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-ap-warning text-(length:--text-headline) font-bold tabular-nums text-white animate-adpp-fade-up"
        >
          {n}
        </span>
        <span className="text-(length:--text-body) font-semibold text-label">Chuẩn bị bắt đầu</span>
      </div>
    </div>
  );
};
