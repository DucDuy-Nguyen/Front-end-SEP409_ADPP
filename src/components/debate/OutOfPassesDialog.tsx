import React, { useEffect, useId, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag, Ticket } from "lucide-react";
import { BUY_DEBATE_PASSES_PATH } from "../../utils/debatePasses";

const primaryButton =
  "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40";
const secondaryButton =
  "inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

interface OutOfPassesDialogProps {
  open: boolean;
  /** Passes the learner has now (from the error's `data`); the sentence leaves the number out when unknown. */
  currentPasses: number | null;
  /** "Để sau", Escape or a click on the backdrop. */
  onClose: () => void;
  /** Runs before "Mua thêm lượt" leaves the page (the room cancels its session that cannot start). */
  beforeLeave?: () => Promise<void> | void;
}

/**
 * "Bạn đã hết lượt AI Debate": shared by the start screens (create a session) and the room (start a session).
 * An alert dialog: the focus goes to "Mua thêm lượt" and stays in the dialog; Escape is "Để sau".
 */
const OutOfPassesDialog: React.FC<OutOfPassesDialogProps> = ({ open, currentPasses, onClose, beforeLeave }) => {
  const navigate = useNavigate();
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const buyRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    buyRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onCloseRef.current();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button, [href]"));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30 backdrop-blur-sm sm:items-center sm:p-(--s-5)"
      onClick={() => onCloseRef.current()}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-label="Bạn đã hết lượt Tranh biện AI"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        data-testid="out-of-passes-dialog"
        onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm space-y-(--s-5) rounded-t-ap-xl bg-elevated p-(--s-6) text-center shadow-ap-lg sm:rounded-ap-xl"
      >
        <span
          aria-hidden="true"
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent"
        >
          <Ticket size={22} />
        </span>
        <div className="space-y-(--s-2)">
          <h2 id={titleId} className="text-(length:--text-headline) font-semibold text-label">
            Bạn đã hết lượt Tranh biện AI
          </h2>
          <p id={bodyId} className="text-(length:--text-callout) text-label-secondary">
            Mỗi phiên tranh biện với AI dùng 1 lượt.
            {currentPasses !== null ? ` Bạn đang có ${currentPasses} lượt.` : ""}
          </p>
        </div>
        <div className="space-y-(--s-2)">
          <button
            ref={buyRef}
            type="button"
            data-testid="out-of-passes-buy"
            onClick={async () => {
              await beforeLeave?.();
              navigate(BUY_DEBATE_PASSES_PATH);
            }}
            className={primaryButton}
          >
            <ShoppingBag size={16} aria-hidden="true" />
            Mua thêm lượt
          </button>
          <button type="button" data-testid="out-of-passes-later" onClick={() => onCloseRef.current()} className={secondaryButton}>
            Để sau
          </button>
        </div>
      </div>
    </div>
  );
};

export default OutOfPassesDialog;

/**
 * "Còn X lượt AI Debate" next to a start button; at 0, "Mua thêm lượt" right there, so the learner does not have to
 * try first. Nothing while the count is unknown.
 */
export const DebatePassesStatus: React.FC<{ remaining: number | null; className?: string }> = ({ remaining, className = "" }) => {
  if (remaining === null) return null;
  const empty = remaining <= 0;
  return (
    <div
      data-testid="debate-passes-status"
      className={`flex flex-wrap items-center justify-between gap-(--s-2) text-(length:--text-caption) ${className}`}
    >
      <span className={empty ? "font-medium text-ap-danger" : "text-label-secondary"}>
        {empty ? "Bạn đã hết lượt AI Debate" : `Còn ${remaining} lượt AI Debate`}
      </span>
      {empty && (
        <Link
          to={BUY_DEBATE_PASSES_PATH}
          data-testid="debate-passes-buy"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-ap-pill bg-accent-soft px-(--s-3) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent hover:text-accent-contrast focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        >
          <ShoppingBag size={14} aria-hidden="true" />
          Mua thêm lượt
        </Link>
      )}
    </div>
  );
};
