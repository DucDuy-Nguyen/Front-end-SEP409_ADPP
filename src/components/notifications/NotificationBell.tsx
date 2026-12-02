import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, Bell, CheckCheck, Loader2 } from "lucide-react";
import { useNotifications } from "../../hooks/useNotifications";
import { useAuth } from "../../hooks/useAuth";
import { ROLES } from "../../utils/constants";
import type { NotificationDto } from "../../types/notification.types";
import NotificationRow from "./NotificationRow";
import { isInternalLink } from "./NotificationToaster";

const iconButton =
  "relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-[background-color,color,transform] duration-(--t-fast) ease-ap hover:bg-canvas-secondary hover:text-label active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

/** The bell of the header: a badge with the unread count and a dropdown with the ten latest. */
const NotificationBell: React.FC = () => {
  const { unreadCount, recent, recentStatus, newCount, loadRecent, markRead, markAllRead } = useNotifications();
  const { role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [ringing, setRinging] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const allPath = role === ROLES.ORGANIZER ? "/organizer/notifications" : "/debater/notifications";

  // The bell rings once for each new notification (not on the first render)
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (newCount === 0) return;
    setRinging(true);
    const t = setTimeout(() => setRinging(false), 800);
    return () => clearTimeout(t);
  }, [newCount]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Keyboard users land inside the dropdown when it opens
  useEffect(() => {
    if (open) dialogRef.current?.focus();
  }, [open]);

  const toggle = () => {
    if (!open) void loadRecent();
    setOpen(!open);
  };

  const openNotification = useCallback(
    (n: NotificationDto) => {
      void markRead(n);
      setOpen(false);
      if (isInternalLink(n.link)) navigate(n.link);
    },
    [markRead, navigate]
  );

  const onMarkAll = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    await markAllRead();
    setMarkingAll(false);
  };

  const badge = unreadCount > 9 ? "9+" : String(unreadCount);
  const label = unreadCount > 0 ? `Thông báo, ${unreadCount} chưa đọc` : "Thông báo";

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        className={iconButton}
        title="Thông báo"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="notification-bell"
      >
        <Bell
          size={19}
          aria-hidden="true"
          className={ringing ? "origin-top animate-[adpp-bell-ring_700ms_ease-in-out_1] motion-reduce:animate-none" : ""}
        />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            aria-hidden="true"
            className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ap-danger px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-canvas tabular-nums"
          >
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-label="Thông báo"
          data-testid="notification-dropdown"
          className="fixed left-3 right-3 top-16 z-50 overflow-hidden outline-none rounded-ap-xl bg-elevated shadow-ap-lg ring-1 ring-separator sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[360px]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-separator px-4 py-3">
            <h2 className="text-(length:--text-headline) font-semibold text-label">Thông báo</h2>
            <button
              type="button"
              onClick={() => void onMarkAll()}
              disabled={unreadCount === 0 || markingAll}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-ap-pill px-2 text-(length:--text-caption) font-medium text-accent transition-colors hover:bg-accent-soft disabled:cursor-default disabled:text-label-tertiary disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
            >
              <CheckCheck size={14} aria-hidden="true" />
              Đánh dấu tất cả đã đọc
            </button>
          </div>

          <div className="max-h-[min(70vh,440px)] overflow-y-auto">
            {recentStatus === "loading" || (recentStatus === "idle" && recent.length === 0) ? (
              <div role="status" className="flex items-center justify-center gap-2 px-4 py-10 text-(length:--text-callout) text-label-secondary">
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                Đang tải thông báo…
              </div>
            ) : recentStatus === "error" && recent.length === 0 ? (
              <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
                <AlertCircle size={20} className="text-ap-danger" aria-hidden="true" />
                <p className="text-(length:--text-callout) text-label-secondary">Không tải được thông báo.</p>
                <button
                  type="button"
                  onClick={() => void loadRecent(true)}
                  className="min-h-9 cursor-pointer rounded-ap-pill bg-canvas-secondary px-4 text-(length:--text-callout) font-medium text-label transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                >
                  Thử lại
                </button>
              </div>
            ) : recent.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <Bell size={22} className="text-label-tertiary" aria-hidden="true" />
                <p className="text-(length:--text-callout) text-label-secondary">Chưa có thông báo nào</p>
              </div>
            ) : (
              <ul className="divide-y divide-separator">
                {recent.map((n) => (
                  <NotificationRow key={n.notificationId} notification={n} onOpen={openNotification} />
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-separator">
            <Link
              to={allPath}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center justify-center text-(length:--text-callout) font-medium text-accent transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:bg-accent-soft"
            >
              Xem tất cả
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
