import { useContext } from "react";
import { NotificationContext, NotificationContextType } from "../context/NotificationContext";

const noop = async () => {};

const defaults: NotificationContextType = {
  unreadCount: 0,
  recent: [],
  recentStatus: "idle",
  toasts: [],
  newCount: 0,
  loadRecent: noop,
  dismissToast: () => {},
  markRead: noop,
  markAllRead: async () => false,
  forget: () => {},
  setUnreadCount: () => {},
};

/** Outside a NotificationProvider (public pages, small tests) there is simply nothing to show. */
export const useNotifications = (): NotificationContextType => useContext(NotificationContext) ?? defaults;

export default useNotifications;
