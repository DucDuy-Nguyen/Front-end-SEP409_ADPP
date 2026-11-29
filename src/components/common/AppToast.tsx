import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, X } from "lucide-react";

export interface AppToastProps {
  message: string;
  /** Optional small button: a link (`to`) or a handler (`onClick`). */
  action?: { label: string; to?: string; onClick?: () => void };
  /** Auto-hide after this many ms (0 = stay). */
  duration?: number;
  /** "warning": an orange mark and ring (something needs attention). */
  tone?: "default" | "warning";
  onClose: () => void;
}

const actionClass =
  "inline-flex min-h-9 shrink-0 items-center rounded-ap-pill bg-accent px-(--s-4) text-accent-contrast transition-colors duration-(--t-fast) hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40";

/** A floating glass pill at the bottom of the screen. */
const AppToast: React.FC<AppToastProps> = ({ message, action, duration = 4000, tone = "default", onClose }) => {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!duration) return;
    const t = setTimeout(() => close.current(), duration);
    return () => clearTimeout(t);
  }, [message, duration]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-(--s-6) z-[80] flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-auto flex max-w-lg items-center gap-(--s-3) rounded-ap-pill bg-elevated/90 py-(--s-2) pl-(--s-5) pr-(--s-2) text-(length:--text-callout) font-medium shadow-ap-lg backdrop-blur-xl backdrop-saturate-150 animate-fade-in motion-reduce:animate-none ${
          tone === "warning" ? "ring-2 ring-ap-warning/60" : ""
        }`}
        data-tone={tone}
      >
        {tone === "warning" && <AlertTriangle size={16} className="shrink-0 text-ap-warning" aria-hidden="true" />}
        <span className="min-w-0">{message}</span>
        {action?.to && (
          <Link
            to={action.to}
            onClick={() => close.current()}
            className={actionClass}
          >
            {action.label}
          </Link>
        )}
        {action && !action.to && action.onClick && (
          <button
            type="button"
            onClick={() => {
              action.onClick?.();
              close.current();
            }}
            className={`${actionClass} cursor-pointer`}
          >
            {action.label}
          </button>
        )}
        <button
          type="button"
          aria-label="Đóng thông báo"
          onClick={() => close.current()}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export default AppToast;
