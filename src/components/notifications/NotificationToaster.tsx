import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { useNotifications } from "../../hooks/useNotifications";
import type { NotificationDto } from "../../types/notification.types";
import NotificationIcon from "./NotificationIcon";

export const TOAST_DURATION_MS = 5000;
export const MAX_VISIBLE_TOASTS = 3;
const EXIT_MS = 200;

/** Only in-app paths: a link from the Backend never takes the learner to another site. */
export const isInternalLink = (link: string | null | undefined): link is string =>
  typeof link === "string" && link.startsWith("/") && !link.startsWith("//") && !link.startsWith("/\\");

interface ToastItemProps {
  notification: NotificationDto;
  onOpen: (n: NotificationDto) => void;
  onDismiss: (id: number) => void;
}

const ToastItem: React.FC<ToastItemProps> = ({ notification, onOpen, onDismiss }) => {
  const [closing, setClosing] = useState(false);
  const remaining = useRef(TOAST_DURATION_MS);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovered = useRef(false);
  const focused = useRef(false);
  const closingRef = useRef(false);

  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const id = notification.notificationId;

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setClosing(true);
    exitTimer.current = setTimeout(() => dismiss.current(id), EXIT_MS);
  }, [id]);

  const start = useCallback(() => {
    if (timer.current || closingRef.current) return;
    startedAt.current = Date.now();
    timer.current = setTimeout(close, Math.max(0, remaining.current));
  }, [close]);

  const pause = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    remaining.current -= Date.now() - startedAt.current;
  }, []);

  const sync = useCallback(() => {
    if (hovered.current || focused.current) pause();
    else start();
  }, [pause, start]);

  useEffect(() => {
    start();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (exitTimer.current) clearTimeout(exitTimer.current);
      timer.current = null;
    };
  }, [start]);

  const open = () => {
    onOpen(notification);
    close();
  };

  return (
    <div
      data-testid="notification-toast"
      data-closing={closing ? "true" : "false"}
      onMouseEnter={() => {
        hovered.current = true;
        sync();
      }}
      onMouseLeave={() => {
        hovered.current = false;
        sync();
      }}
      onFocus={() => {
        focused.current = true;
        sync();
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        focused.current = false;
        sync();
      }}
      className={`pointer-events-auto relative rounded-ap-xl bg-elevated/95 shadow-ap-lg ring-1 ring-separator backdrop-blur-xl backdrop-saturate-150 transition-[opacity,transform] duration-200 ease-ap motion-reduce:transition-none ${
        closing ? "translate-x-4 opacity-0 motion-reduce:translate-x-0" : "animate-[adpp-toast-in_280ms_var(--ease)_both] motion-reduce:animate-none"
      }`}
    >
      <button
        type="button"
        onClick={open}
        className="flex w-full cursor-pointer items-start gap-3 rounded-ap-xl p-3 pr-11 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <NotificationIcon type={notification.type} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-(length:--text-callout) font-semibold text-label">{notification.title}</span>
          <span className="mt-0.5 line-clamp-2 block text-(length:--text-caption) text-label-secondary">{notification.message}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          close();
        }}
        aria-label="Đóng thông báo"
        className="absolute right-2 top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-label-tertiary transition-colors hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
};

/**
 * New notifications as toasts at the top right (under the header, so the bell stays free):
 * three at a time, the newest on top, the rest wait; each goes away by itself after 5 seconds.
 */
const NotificationToaster: React.FC = () => {
  const { toasts, dismissToast, markRead } = useNotifications();
  const navigate = useNavigate();

  const open = useCallback(
    (n: NotificationDto) => {
      void markRead(n);
      if (isInternalLink(n.link)) navigate(n.link);
    },
    [markRead, navigate]
  );

  // Oldest first in the store: the first three show, the newest of them on top
  const visible = toasts.slice(0, MAX_VISIBLE_TOASTS).reverse();

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="notification-toaster"
      className="pointer-events-none fixed right-4 top-20 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
    >
      {visible.map((n) => (
        <ToastItem key={n.notificationId} notification={n} onOpen={open} onDismiss={dismissToast} />
      ))}
    </div>
  );
};

export default NotificationToaster;
