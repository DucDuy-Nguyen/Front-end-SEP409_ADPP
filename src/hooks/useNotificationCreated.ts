import { useEffect, useRef } from "react";
import { creditHub } from "../services/creditHub";
import type { NotificationDto } from "../types/notification.types";

/** Runs the handler on every "NotificationCreated" from the hub; removed on unmount. */
export const useNotificationCreated = (handler: (notification: NotificationDto) => void) => {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => creditHub.onNotificationCreated((n) => latest.current(n)), []);
};

export default useNotificationCreated;
