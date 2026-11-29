import React, { useEffect, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";

/** After this long without a result we tell the user that grading can take a while. */
export const GRADING_SLOW_HINT_AFTER_MS = 15_000;

export interface GradingOverlayProps {
  /** What is running now, e.g. "Đang tổng hợp kết quả...". */
  message: string;
  /** Optional handler for returning to the debate room / previous page while grading runs in the background. */
  onBack?: () => void;
  backLabel?: string;
}

/** Full-screen "grading in progress" overlay shown while the final evaluation requests run. */
const GradingOverlay: React.FC<GradingOverlayProps> = ({ message, onBack, backLabel = "Quay lại" }) => {
  const [showSlowHint, setShowSlowHint] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowSlowHint(true), GRADING_SLOW_HINT_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Đang chấm điểm phiên tranh biện"
      data-testid="grading-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0C1627] border border-slate-200 dark:border-slate-800 shadow-xl px-6 py-7 text-center space-y-3">
        <Loader2 size={32} className="mx-auto animate-spin text-[#0B5ED7] dark:text-[#60A5FA]" />
        <h2 className="text-base font-black text-slate-900 dark:text-[#F8FAFC]">
          Đang chấm điểm phiên tranh biện...
        </h2>
        <p
          data-testid="grading-progress"
          aria-live="polite"
          className="text-sm font-semibold text-[#0B5ED7] dark:text-[#60A5FA]"
        >
          {message}
        </p>
        {showSlowHint && (
          <p data-testid="grading-slow-hint" className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Quá trình chấm có thể mất đến 1 phút. Bạn có thể đóng trang, kết quả vẫn được lưu.
          </p>
        )}
        {onBack && (
          <div className="pt-2">
            <button
              type="button"
              data-testid="grading-overlay-back-btn"
              onClick={onBack}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>{backLabel}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default GradingOverlay;
