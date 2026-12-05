import React, { useEffect, useRef } from "react";
import { Loader2, X } from "lucide-react";
import { dangerBtn, primaryBtn, secondaryBtn } from "./organizerUi";
import DialogError from "./DialogError";

interface Props {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  /** Why the action failed; the sheet stays open. */
  error?: string;
  /** A fix next to the error (e.g. "Sửa hạn đăng ký"). */
  errorAction?: React.ReactNode;
  /** Extra content under the message (e.g. a consent checkbox) */
  children?: React.ReactNode;
  /** Keeps the confirm button off (e.g. until a box is ticked) */
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A small confirm dialog: a sheet from the bottom on phones, centred on wider screens. */
const ConfirmSheet: React.FC<Props> = ({ title, message, confirmLabel, destructive, busy, error, errorAction, children, confirmDisabled, onConfirm, onCancel }) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = () => {
    if (!busy) onCancel();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && cancel.current()}
    >
      <div className="w-full max-w-md space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
        <div className="flex items-start justify-between gap-(--s-3)">
          <h2 id="confirm-title" className="text-(length:--text-headline) font-semibold leading-snug">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            disabled={busy}
            onClick={() => cancel.current()}
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors hover:bg-canvas-secondary hover:text-label disabled:opacity-40"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p id="confirm-message" className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">
          {message}
        </p>
        {children}
        {error && <DialogError message={error} action={errorAction} />}
        <div className="grid grid-cols-2 gap-(--s-3) pt-(--s-1)">
          <button ref={cancelRef} type="button" onClick={() => cancel.current()} disabled={busy} className={`${secondaryBtn} w-full justify-center`}>
            Hủy
          </button>
          <button type="button" onClick={onConfirm} disabled={busy || confirmDisabled} className={`${destructive ? dangerBtn : primaryBtn} w-full justify-center`}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmSheet;
