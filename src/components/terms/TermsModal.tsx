import React, { useEffect, useRef } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import TermsViewer from "./TermsViewer";
import type { TermsDocument } from "../../types/terms.types";
import { secondaryBtn } from "../../pages/organizer/shared/organizerUi";

interface Props {
  terms: TermsDocument | null;
  loading?: boolean;
  error?: string;
  /** Shown above the text, e.g. "Quy định vừa được cập nhật, vui lòng đọc lại" */
  notice?: string;
  onClose: () => void;
  onRetry?: () => void;
}

/** The terms in a dialog (read only). Opening it never leaves the page. */
const TermsModal: React.FC<Props> = ({ terms, loading, error, notice, onClose, onRetry }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quy định"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && close.current()}
    >
      <div className="max-h-[92vh] w-full max-w-3xl space-y-(--s-3) overflow-y-auto rounded-ap-xl bg-canvas p-(--s-6) shadow-ap-lg">
        <div className="flex justify-end">
          <button ref={closeRef} type="button" aria-label="Đóng" onClick={() => close.current()} className={`${secondaryBtn} !px-3`}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {notice && (
          <p role="status" data-testid="terms-notice" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout)">
            <AlertCircle size={16} className="shrink-0 text-ap-warning" aria-hidden="true" />
            {notice}
          </p>
        )}
        {terms ? (
          <TermsViewer terms={terms} heightClass="h-[55vh]" />
        ) : loading ? (
          <p role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary">
            <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Đang tải...
          </p>
        ) : (
          <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
            <span className="min-w-0 flex-1">{error || "Không tải được quy định."}</span>
            {onRetry && (
              <button type="button" onClick={onRetry} className={secondaryBtn}>
                Thử lại
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TermsModal;
