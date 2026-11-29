import { formatLocalDateTime, isBefore } from "../../../utils/competitionTime";

interface Planned {
  registrationStart?: string | null;
  registrationEnd?: string | null;
  startDate?: string | null;
}

/** Opening before the planned time asks first; null = open right away. */
export const openRegistrationConfirm = (c: Planned, now = Date.now()) =>
  isBefore(c.registrationStart, now) ? `Mở đăng ký sớm hơn dự kiến (${formatLocalDateTime(c.registrationStart)})?` : null;

/** Closing before the deadline asks first; null = close right away. */
export const closeRegistrationConfirm = (c: Planned, now = Date.now()) =>
  isBefore(c.registrationEnd, now) ? "Đóng đăng ký sớm? Người dùng sẽ không đăng ký thêm được" : null;

/** Starting always asks; the text says when it is earlier than planned. No time check blocks it. */
export const startConfirm = (c: Planned, now = Date.now()) =>
  isBefore(c.startDate, now) ? `Giải dự kiến bắt đầu lúc ${formatLocalDateTime(c.startDate)}. Bắt đầu ngay bây giờ?` : "Bắt đầu giải?";
