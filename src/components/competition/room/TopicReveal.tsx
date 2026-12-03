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

/** The topic just revealed, with the preparation clock counting to turn 1. */
export const TopicRevealCard: React.FC<RevealProps> = ({ motion, secondsLeft, animate }) => (
  <section
    data-testid="topic-reveal-card"
    aria-labelledby="topic-reveal-title"
    className="mx-auto my-(--s-3) w-[calc(100%-2rem)] max-w-3xl rounded-ap-xl bg-elevated p-(--s-5) shadow-ap-md sm:p-(--s-6)"
  >
    <div className="flex flex-col gap-(--s-4) sm:flex-row sm:items-center sm:justify-between">
      <div className={`min-w-0 space-y-1 ${animate ? "animate-adpp-topic-reveal" : ""}`}>
        <p id="topic-reveal-title" className="inline-flex items-center gap-1 text-(length:--text-caption) font-semibold uppercase tracking-wide text-accent">
          <Megaphone size={13} aria-hidden="true" /> Đề đã được công bố
        </p>
        <p data-testid="revealed-motion" className="text-(length:--text-title) font-semibold leading-(--leading-tight) text-label">
          {motion}
        </p>
      </div>
      <div
        className="flex shrink-0 flex-col items-start rounded-ap-lg bg-canvas-secondary px-(--s-4) py-(--s-3) sm:items-end"
        role="timer"
        aria-label={`Thời gian chuẩn bị còn ${prepClock(secondsLeft)}`}
      >
        <span className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-label-secondary">
          <Hourglass size={13} aria-hidden="true" /> Chuẩn bị
        </span>
        <span data-testid="prep-clock" className="font-mono text-(length:--text-title) font-semibold tabular-nums text-label">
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
