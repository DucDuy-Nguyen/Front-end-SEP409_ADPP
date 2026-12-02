import axiosClient from "./axiosClient";
import { ApiResponse, NotificationDto, NotificationPage, NotificationQuery } from "../types";

/** My notifications (the Backend only ever returns mine; 404 on someone else's id). */
const notificationApi = {
  list: (query: NotificationQuery = {}): Promise<ApiResponse<NotificationPage>> =>
    axiosClient.get("/notifications", {
      params: { page: query.page ?? 1, pageSize: query.pageSize ?? 20, unreadOnly: query.unreadOnly ?? false },
    }),

  getUnreadCount: (): Promise<ApiResponse<{ unreadCount: number }>> => axiosClient.get("/notifications/unread-count"),

  markRead: (id: number): Promise<ApiResponse<NotificationDto>> => axiosClient.patch(`/notifications/${id}/read`),

  markAllRead: (): Promise<ApiResponse<{ updated: number; unreadCount: number }>> =>
    axiosClient.patch("/notifications/read-all"),

  remove: (id: number): Promise<ApiResponse<{ notificationId: number }>> => axiosClient.delete(`/notifications/${id}`),
};

export default notificationApi;
