/** A notification the Backend stored for me (and pushed through the hub as "NotificationCreated"). */
export interface NotificationDto {
  notificationId: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  data: Record<string, unknown> | null;
  isRead: boolean;
  /** ISO, UTC */
  createdAt: string;
  readAt: string | null;
}

export interface NotificationPage {
  items: NotificationDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  unreadCount: number;
  hasNextPage: boolean;
}

export interface NotificationQuery {
  page?: number;
  /** 50 at most */
  pageSize?: number;
  unreadOnly?: boolean;
}
