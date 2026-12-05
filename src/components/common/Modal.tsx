import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
  /** Whether clicking the backdrop closes the modal (default: true). Set false on form modals to prevent accidental data loss. */
  closeOnOutsideClick?: boolean;
  /** Whether pressing Escape closes the modal (default: true). Set false on form modals with unsaved changes protection. */
  closeOnEscape?: boolean;
  /** Disables all close actions (X button, Escape, backdrop) while an async operation is in flight. */
  disableClose?: boolean;
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  maxWidth = "max-w-lg",
  closeOnOutsideClick = true,
  closeOnEscape = true,
  disableClose = false,
}) => {
  const mouseDownOnBackdropRef = useRef(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && closeOnEscape && !disableClose) {
        onClose();
      }
    };

    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, closeOnEscape, disableClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="modal-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) p-0 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4"
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOnBackdrop = mouseDownOnBackdropRef.current;
        mouseDownOnBackdropRef.current = false;
        if (!disableClose && closeOnOutsideClick && startedOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-ap-xl bg-elevated text-label shadow-ap-lg animate-in fade-in zoom-in-95 duration-200 sm:rounded-ap-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-separator px-5 py-4 sm:px-6">
          <h3 className="min-w-0 flex-1 break-words text-[19px] sm:text-[22px] leading-snug font-semibold tracking-tight">{title}</h3>
          <button
            type="button"
            aria-label="Đóng"
            disabled={disableClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-label-secondary transition-colors hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => {
              if (!disableClose) onClose();
            }}
          >
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-separator bg-elevated px-5 py-4 sm:gap-3 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default Modal;
