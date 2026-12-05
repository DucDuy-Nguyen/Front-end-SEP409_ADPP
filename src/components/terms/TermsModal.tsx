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
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-ap-xl bg-canvas shadow-ap-lg">
        <div className="flex items-center justify-between gap-(--s-3) border-b border-separator px-(--s-6) py-(--s-4)">
          <span className="text-(length:--text-callout) font-semibold text-label-secondary">
            Quy định &amp; Điều khoản
          </span>
          <button
            ref={closeRef}
            type="button"
            aria-label="Đóng"
            onClick={() => close.current()}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-(--s-4) overflow-y-auto px-(--s-6) py-(--s-5)">
          {notice && (
            <p role="status" data-testid="terms-notice" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout)">
              <AlertCircle size={16} className="shrink-0 text-ap-warning" aria-hidden="true" />
              {notice}
            </p>
          )}
          {terms ? (
            <TermsViewer terms={terms} heightClass="h-[52vh]" />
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

        <div className="flex justify-end border-t border-separator bg-canvas px-(--s-6) py-(--s-3)">
          <button type="button" onClick={() => close.current()} className={`${secondaryBtn} min-w-[112px] justify-center`}>
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};

export default TermsModal;
