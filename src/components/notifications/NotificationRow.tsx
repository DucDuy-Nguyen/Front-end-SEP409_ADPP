import React from "react";
import type { NotificationDto } from "../../types/notification.types";
import { formatRelativeTime } from "../../utils/relativeTime";
import NotificationIcon from "./NotificationIcon";

interface NotificationRowProps {
  notification: NotificationDto;
  onOpen: (n: NotificationDto) => void;
  /** Extra control at the right (the page's delete button) */
  trailing?: React.ReactNode;
}

/** One notification: icon, title, two lines of message, "5 phút trước"; unread ones are tinted with a blue dot. */
const NotificationRow: React.FC<NotificationRowProps> = ({ notification: n, onOpen, trailing }) => (
  <li
    data-testid="notification-row"
    data-unread={n.isRead ? "false" : "true"}
    className={`relative flex items-stretch ${n.isRead ? "" : "bg-accent-soft"}`}
  >
    <button
      type="button"
      onClick={() => onOpen(n)}
      className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas-secondary focus-visible:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40"
    >
      <NotificationIcon type={n.type} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className={`truncate text-(length:--text-callout) text-label ${n.isRead ? "font-medium" : "font-semibold"}`}>{n.title}</span>
          {!n.isRead && (
            <>
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
              <span className="sr-only">Chưa đọc</span>
            </>
          )}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-(length:--text-caption) text-label-secondary">{n.message}</span>
        <span className="mt-1 block text-(length:--text-caption) text-label-tertiary">{formatRelativeTime(n.createdAt)}</span>
      </span>
    </button>
    {trailing}
  </li>
);

export default NotificationRow;
