import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Bell, CheckCheck, Loader2, Trash2 } from "lucide-react";
import notificationApi from "../../../api/notificationApi";
import NotificationRow from "../../../components/notifications/NotificationRow";
import { isInternalLink } from "../../../components/notifications/NotificationToaster";
import { useNotifications } from "../../../hooks/useNotifications";
import type { NotificationDto } from "../../../types/notification.types";

type Tab = "all" | "unread";
const PAGE_SIZE = 20;

const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "unread", label: "Chưa đọc" },
];

/** "Thông báo": every notification, newest first; All / Unread, "Tải thêm", delete one. */
const Notifications: React.FC = () => {
  const { unreadCount, markRead, markAllRead, forget, setUnreadCount } = useNotifications();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  // A late answer of an older tab must not overwrite the current one
  const requestId = useRef(0);

  const load = useCallback(
    async (nextPage: number, which: Tab, append: boolean) => {
      const id = ++requestId.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const res = await notificationApi.list({ page: nextPage, pageSize: PAGE_SIZE, unreadOnly: which === "unread" });
        if (id !== requestId.current) return;
        if (!res?.success || !res.data) throw new Error("bad response");
        const incoming = Array.isArray(res.data.items) ? res.data.items : [];
        setItems((prev) => {
          if (!append) return incoming;
          const known = new Set(prev.map((n) => n.notificationId));
          return [...prev, ...incoming.filter((n) => !known.has(n.notificationId))];
        });
        setPage(nextPage);
        setHasNext(Boolean(res.data.hasNextPage));
        if (typeof res.data.unreadCount === "number") setUnreadCount(res.data.unreadCount);
      } catch {
        if (id !== requestId.current) return;
        setError(append ? "Không tải thêm được thông báo." : "Không tải được thông báo.");
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [setUnreadCount]
  );

  useEffect(() => {
    void load(1, tab, false);
  }, [tab, load]);

  const open = (n: NotificationDto) => {
    void markRead(n);
    setItems((list) => (tab === "unread" ? list : list.map((x) => (x.notificationId === n.notificationId ? { ...x, isRead: true } : x))));
    if (isInternalLink(n.link)) navigate(n.link);
  };

  const remove = async (n: NotificationDto) => {
    setNotice("");
    try {
      await notificationApi.remove(n.notificationId);
      setItems((list) => list.filter((x) => x.notificationId !== n.notificationId));
      forget(n);
    } catch {
      setNotice("Không xóa được thông báo. Vui lòng thử lại.");
    }
  };

  const onMarkAll = async () => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    const ok = await markAllRead();
    if (ok) setItems((list) => (tab === "unread" ? [] : list.map((x) => ({ ...x, isRead: true }))));
    else setNotice("Không đánh dấu được. Vui lòng thử lại.");
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-(length:--text-title) font-semibold text-label">Thông báo</h1>
        <button
          type="button"
          onClick={() => void onMarkAll()}
          disabled={unreadCount === 0 || busy}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-canvas-secondary px-4 text-(length:--text-callout) font-medium text-label transition-colors hover:bg-accent-soft disabled:cursor-default disabled:text-label-tertiary disabled:hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        >
          <CheckCheck size={16} aria-hidden="true" />
          Đánh dấu tất cả đã đọc
        </button>
      </div>

      <div role="tablist" aria-label="Lọc thông báo" className="mt-4 inline-flex rounded-ap-pill bg-canvas-secondary p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`notifications-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="notifications-panel"
            onClick={() => setTab(t.id)}
            className={`min-h-9 cursor-pointer rounded-ap-pill px-4 text-(length:--text-callout) font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
              tab === t.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
            }`}
          >
            {t.label}
            {t.id === "unread" && unreadCount > 0 ? ` (${unreadCount > 99 ? "99+" : unreadCount})` : ""}
          </button>
        ))}
      </div>

      {notice && (
        <p role="alert" className="mt-3 text-(length:--text-callout) text-ap-danger">
          {notice}
        </p>
      )}

      <section
        id="notifications-panel"
        role="tabpanel"
        aria-labelledby={`notifications-tab-${tab}`}
        className="mt-4 overflow-hidden rounded-ap-xl bg-elevated shadow-ap-sm ring-1 ring-separator"
      >
        {loading ? (
          <div role="status" className="flex items-center justify-center gap-2 px-4 py-16 text-(length:--text-callout) text-label-secondary">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            Đang tải thông báo…
          </div>
        ) : error && items.length === 0 ? (
          <div role="alert" className="flex flex-col items-center gap-3 px-4 py-16 text-center">
            <AlertCircle size={22} className="text-ap-danger" aria-hidden="true" />
            <p className="text-(length:--text-callout) text-label-secondary">{error}</p>
            <button
              type="button"
              onClick={() => void load(1, tab, false)}
              className="min-h-11 cursor-pointer rounded-ap-pill bg-accent px-5 text-(length:--text-callout) font-medium text-accent-contrast transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
            >
              Thử lại
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
            <Bell size={24} className="text-label-tertiary" aria-hidden="true" />
            <p className="text-(length:--text-callout) text-label-secondary">
              {tab === "unread" ? "Bạn đã đọc hết thông báo" : "Chưa có thông báo nào"}
            </p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-separator">
              {items.map((n) => (
                <NotificationRow
                  key={n.notificationId}
                  notification={n}
                  onOpen={open}
                  trailing={
                    <button
                      type="button"
                      onClick={() => void remove(n)}
                      aria-label={`Xóa thông báo: ${n.title}`}
                      title="Xóa"
                      className="m-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center self-center rounded-full text-label-tertiary transition-colors hover:bg-ap-danger/10 hover:text-ap-danger focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  }
                />
              ))}
            </ul>
            {error && (
              <p role="alert" className="px-4 py-2 text-center text-(length:--text-caption) text-ap-danger">
                {error}
              </p>
            )}
            {hasNext && (
              <div className="border-t border-separator p-3 text-center">
                <button
                  type="button"
                  onClick={() => void load(page + 1, tab, true)}
                  disabled={loadingMore}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-ap-pill bg-canvas-secondary px-5 text-(length:--text-callout) font-medium text-label transition-colors hover:bg-accent-soft disabled:cursor-default disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                >
                  {loadingMore && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                  Tải thêm
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

export default Notifications;
