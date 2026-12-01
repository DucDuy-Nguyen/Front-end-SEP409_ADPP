import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Lock } from "lucide-react";
import { NOT_PARTICIPANT_MESSAGE } from "../../utils/debateErrors";

export const DEBATE_HISTORY_PATH = "/debater/history";
export const HOME_PATH = "/";

const primary =
  "inline-flex min-h-11 items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40";
const secondary =
  "inline-flex min-h-11 items-center justify-center rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

/**
 * MSG11: the learner may not open this debate (403 NOT_PARTICIPANT, or JoinRoom refused with the same text).
 * Shown instead of the room or the report: nothing of the debate is loaded, nothing is retried.
 */
const AccessDeniedScreen: React.FC<{ message?: string | null }> = ({ message }) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The page was replaced: a screen reader starts from the title
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      data-testid="debate-access-denied"
      aria-labelledby="debate-access-denied-title"
      aria-describedby="debate-access-denied-message"
      className="mx-auto mt-(--s-8) max-w-lg space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) text-center shadow-ap-md animate-fade-in motion-reduce:animate-none sm:p-(--s-7)"
    >
      <span
        aria-hidden="true"
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-canvas-secondary text-label-secondary"
      >
        <Lock size={24} />
      </span>
      <h1
        id="debate-access-denied-title"
        ref={titleRef}
        tabIndex={-1}
        className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display) text-label focus:outline-none"
      >
        Không có quyền truy cập
      </h1>
      <p
        id="debate-access-denied-message"
        data-testid="debate-access-denied-message"
        className="text-(length:--text-body) leading-(--leading-body) text-label-secondary"
      >
        {message?.trim() || NOT_PARTICIPANT_MESSAGE}
      </p>
      <div className="flex flex-col items-stretch gap-(--s-2) pt-(--s-2) sm:flex-row sm:justify-center">
        <Link to={DEBATE_HISTORY_PATH} data-testid="debate-access-denied-history" className={primary}>
          Về lịch sử tranh biện <ArrowRight size={15} aria-hidden="true" />
        </Link>
        <Link to={HOME_PATH} data-testid="debate-access-denied-home" className={secondary}>
          Trang chủ
        </Link>
      </div>
    </section>
  );
};

export default AccessDeniedScreen;
