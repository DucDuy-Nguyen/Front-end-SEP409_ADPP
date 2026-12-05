import React, { createContext, useCallback, useEffect, useMemo, useRef, useState, ReactNode } from "react";
import notificationApi from "../api/notificationApi";
import { creditHub } from "../services/creditHub";
import { useNotificationCreated } from "../hooks/useNotificationCreated";
import type { NotificationDto } from "../types/notification.types";

export const RECENT_SIZE = 10;

export type RecentStatus = "idle" | "loading" | "ready" | "error";

export interface NotificationContextType {
  unreadCount: number;
  recent: NotificationDto[];
  recentStatus: RecentStatus;
  /** Toasts not closed yet, oldest first (the toaster shows the first three and queues the rest). */
  toasts: NotificationDto[];
  /** Goes up on every new notification (the bell rings when it changes). */
  newCount: number;
  loadRecent: (force?: boolean) => Promise<void>;
  dismissToast: (id: number) => void;
  /** Marks one as read (optimistic; rolled back if the Backend refuses). */
  markRead: (n: NotificationDto) => Promise<void>;
  markAllRead: () => Promise<boolean>;
  /** A deleted notification: out of the recent list and, if unread, off the badge. */
  forget: (n: NotificationDto) => void;
  setUnreadCount: (count: number) => void;
}

export const NotificationContext = createContext<NotificationContextType | null>(null);

const asCount = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

export const NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [unreadCount, setUnreadCountState] = useState(0);
  const [recent, setRecent] = useState<NotificationDto[]>([]);
  const [recentStatus, setRecentStatus] = useState<RecentStatus>("idle");
  const [toasts, setToasts] = useState<NotificationDto[]>([]);
  const [newCount, setNewCount] = useState(0);

  // Ids already counted (a hub replay must not count twice); only the latest ones are kept
  const seen = useRef(new Set<number>());
  const remember = (id: number) => {
    seen.current.add(id);
    if (seen.current.size > 200) seen.current.delete(seen.current.values().next().value as number);
  };
  // Goes up on every NotificationCreated: a server count that was asked for before it may not include it
  const createdSeq = useRef(0);
  const statusRef = useRef<RecentStatus>("idle");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const setStatus = (s: RecentStatus) => {
    statusRef.current = s;
    setRecentStatus(s);
  };

  const refreshCount = useCallback(async (retry = true): Promise<void> => {
    const before = createdSeq.current;
    try {
      const res = await notificationApi.getUnreadCount();
      if (!mounted.current || !res?.success || !res.data) return;
      // A notification arrived while asking: this number may be older than it, so ask once more
      if (before !== createdSeq.current) {
        if (retry) await refreshCount(false);
        return;
      }
      setUnreadCountState(asCount(res.data.unreadCount));
    } catch {
      // The badge keeps what it had; the next event or reconnect corrects it
    }
  }, []);

  const loadRecent = useCallback(async (force = false) => {
    if (statusRef.current === "loading") return;
    if (statusRef.current === "ready" && !force) return;
    // A silent refresh keeps the list on screen
    if (statusRef.current !== "ready") setStatus("loading");
    const before = createdSeq.current;
    try {
      const res = await notificationApi.list({ page: 1, pageSize: RECENT_SIZE });
      if (!mounted.current) return;
      if (res?.success && res.data) {
        const items = Array.isArray(res.data.items) ? res.data.items : [];
        const arrived = before !== createdSeq.current;
        items.forEach((n) => remember(n.notificationId));
        // Ones that came through the hub meanwhile stay at the top
        setRecent((list) => {
          const known = new Set(items.map((n) => n.notificationId));
          const fresh = arrived ? list.filter((n) => !known.has(n.notificationId) && Date.parse(n.createdAt) >= (Date.parse(items[0]?.createdAt ?? "") || 0)) : [];
          return [...fresh, ...items].slice(0, RECENT_SIZE);
        });
        if (arrived) void refreshCount();
        else if (typeof res.data.unreadCount === "number") setUnreadCountState(asCount(res.data.unreadCount));
        setStatus("ready");
      } else {
        setStatus(statusRef.current === "ready" ? "ready" : "error");
      }
    } catch {
      if (mounted.current) setStatus(statusRef.current === "ready" ? "ready" : "error");
    }
  }, [refreshCount]);

  const tabIdRef = useRef(`tab_${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    void creditHub.connect();
    void refreshCount();
    const unsubReconnect = creditHub.onReconnect(() => {
      void refreshCount();
      if (statusRef.current === "ready") void loadRecent(true);
    });

    // Cross-tab read-state synchronization for the same account (ignores messages from self)
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("adpp_notifications_sync");
        bc.onmessage = (ev) => {
          const msg = ev.data as { sender?: string; type?: string; notificationId?: number } | null;
          if (!msg || !mounted.current || msg.sender === tabIdRef.current) return;
          if (msg.type === "mark_read" && typeof msg.notificationId === "number") {
            setRecent((list) => {
              const target = list.find((x) => x.notificationId === msg.notificationId);
              if (target && !target.isRead) {
                setUnreadCountState((c) => Math.max(0, c - 1));
              }
              return list.map((x) => (x.notificationId === msg.notificationId ? { ...x, isRead: true } : x));
            });
          } else if (msg.type === "mark_all_read") {
            setRecent((list) => list.map((x) => ({ ...x, isRead: true })));
            setUnreadCountState(0);
          }
        };
      } catch {
        bc = null;
      }
    }

    return () => {
      unsubReconnect();
      bc?.close();
    };
  }, [refreshCount, loadRecent]);

  useNotificationCreated((n) => {
    // The same notification can arrive twice (hub replay after a reconnect)
    if (seen.current.has(n.notificationId)) return;
    remember(n.notificationId);
    createdSeq.current += 1;
    if (!n.isRead) setUnreadCountState((c) => c + 1);
    setRecent((list) => [n, ...list.filter((x) => x.notificationId !== n.notificationId)].slice(0, RECENT_SIZE));
    setToasts((list) => [...list, n]);
    setNewCount((c) => c + 1);
  });

  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((n) => n.notificationId !== id));
  }, []);

  const setUnreadCount = useCallback((count: number) => setUnreadCountState(asCount(count)), []);

  const markRead = useCallback(async (n: NotificationDto) => {
    if (n.isRead) return;
    const flip = (isRead: boolean) =>
      setRecent((list) => list.map((x) => (x.notificationId === n.notificationId ? { ...x, isRead } : x)));
    flip(true);
    setUnreadCountState((c) => Math.max(0, c - 1));
    try {
      await notificationApi.markRead(n.notificationId);
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const bc = new BroadcastChannel("adpp_notifications_sync");
          bc.postMessage({ sender: tabIdRef.current, type: "mark_read", notificationId: n.notificationId });
          bc.close();
        } catch {}
      }
    } catch {
      if (!mounted.current) return;
      flip(false);
      setUnreadCountState((c) => c + 1);
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      const res = await notificationApi.markAllRead();
      if (!mounted.current) return false;
      setRecent((list) => list.map((x) => ({ ...x, isRead: true })));
      setUnreadCountState(res?.success && res.data ? asCount(res.data.unreadCount) : 0);
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const bc = new BroadcastChannel("adpp_notifications_sync");
          bc.postMessage({ sender: tabIdRef.current, type: "mark_all_read" });
          bc.close();
        } catch {}
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const forget = useCallback((n: NotificationDto) => {
    setRecent((list) => list.filter((x) => x.notificationId !== n.notificationId));
    setToasts((list) => list.filter((x) => x.notificationId !== n.notificationId));
    if (!n.isRead) setUnreadCountState((c) => Math.max(0, c - 1));
  }, []);

  const value = useMemo<NotificationContextType>(
    () => ({
      unreadCount,
      recent,
      recentStatus,
      toasts,
      newCount,
      loadRecent,
      dismissToast,
      markRead,
      markAllRead,
      forget,
      setUnreadCount,
    }),
    [unreadCount, recent, recentStatus, toasts, newCount, loadRecent, dismissToast, markRead, markAllRead, forget, setUnreadCount]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};
